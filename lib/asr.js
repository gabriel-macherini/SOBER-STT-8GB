// Local Qwen3-ASR transcription through llama-server.
//
// One llama-server process, spawned on demand with the ASR GGUF and its audio
// projector (mmproj). The runner owns idle/lifecycle policy; this module only
// starts the server, transcribes a WAV through the OpenAI-compatible
// /v1/audio/transcriptions endpoint, and kills the process.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const STARTUP_TIMEOUT_MS = 30_000;
const HEALTH_TIMEOUT_MS = 800;

const cfg = {
  bin: "",
  model: "",
  mmproj: "",
  port: 8080,
  context: 8192,
};

let logger = null;
let proc = null;
let starting = null;
let killing = false;

// Flag names churn between llama.cpp releases (e.g. b11429 removed --no-mmap
// in favor of --load-mode). Probe once per binary so custom builds keep working.
const helpCache = new Map();
function supports(bin, flag) {
  if (!helpCache.has(bin)) {
    try {
      helpCache.set(bin, execFileSync(bin, ["--help"], { encoding: "utf8", timeout: 15000 }));
    } catch {
      helpCache.set(bin, "");
    }
  }
  return helpCache.get(bin).includes(flag);
}

function serverArgs() {
  const args = [
    "-m",
    cfg.model,
    "--mmproj",
    cfg.mmproj,
    "--host",
    "127.0.0.1",
    "--port",
    String(cfg.port),
    "-c",
    String(cfg.context),
    "--jinja",
    "--temp",
    "0",
    "-ngl",
    "99",
    "--flash-attn",
    "on",
  ];
  // Trailing space: "--reasoning " must not match old "--reasoning-format".
  if (supports(cfg.bin, "--reasoning ")) args.push("--reasoning", "off");
  if (supports(cfg.bin, "--load-mode")) args.push("--load-mode", "none");
  else if (supports(cfg.bin, "--no-mmap")) args.push("--no-mmap");
  return args;
}

export function configureAsr(opts, log) {
  if (log) logger = log;
  if (!opts) return;
  if (opts.llamaBin) cfg.bin = opts.llamaBin;
  if (opts.asrModel) cfg.model = opts.asrModel;
  if (opts.asrMmproj) cfg.mmproj = opts.asrMmproj;
  if (opts.asrPort) cfg.port = opts.asrPort;
  if (opts.asrContext) cfg.context = opts.asrContext;
}

export function asrFiles() {
  return { llamaBin: cfg.bin, asrModel: cfg.model, asrMmproj: cfg.mmproj };
}

async function isAlive(timeoutMs = HEALTH_TIMEOUT_MS) {
  try {
    const resp = await fetch(`http://127.0.0.1:${cfg.port}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function killAsr() {
  starting = null;
  const child = proc;
  proc = null;
  if (!child) return;
  killing = true;
  logger?.log("ASR", "Killing llama-server", "debug");
  try {
    child.kill("SIGTERM");
  } catch {}
  const force = setTimeout(() => {
    try {
      child.kill("SIGKILL");
    } catch {}
  }, 2000);
  force.unref?.();
}

export async function ensureAsr() {
  if (!cfg.bin || !fs.existsSync(cfg.bin)) throw new Error(`llama-server not found: ${cfg.bin}`);
  if (!cfg.model || !fs.existsSync(cfg.model)) throw new Error(`Model not found: ${cfg.model}`);
  if (!cfg.mmproj || !fs.existsSync(cfg.mmproj)) {
    throw new Error(`mmproj not found: ${cfg.mmproj}`);
  }

  if (await isAlive(600)) return;
  if (starting) {
    await starting;
    return;
  }
  if (proc && !(await isAlive(400))) killAsr();

  logger?.log("ASR", `Spawning llama-server on 127.0.0.1:${cfg.port}`, "debug");
  killing = false;
  const child = spawn(cfg.bin, serverArgs(), {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    cwd: path.dirname(cfg.bin),
  });
  proc = child;

  child.stdout.on("data", (data) =>
    logger?.log("ASR", `stdout: ${data.toString().trim().slice(0, 400)}`, "debug"),
  );
  child.stderr.on("data", (data) =>
    logger?.log("ASR", `stderr: ${data.toString().trim().slice(0, 400)}`, "debug"),
  );
  child.on("exit", (code) => {
    const expected = code === 0 || code === null || killing;
    logger?.log("ASR", `llama-server exited code=${code}`, expected ? "debug" : "warn");
    if (proc === child) proc = null;
  });
  child.on("error", (err) => {
    logger?.log("ASR", `llama-server spawn error: ${err.message}`, "error");
    if (proc === child) proc = null;
  });

  const startedAt = Date.now();
  const ready = (async () => {
    while (Date.now() - startedAt < STARTUP_TIMEOUT_MS) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (proc !== child) throw new Error("llama-server stopped during startup");
      if (await isAlive(600)) {
        logger?.log("ASR", `Ready on 127.0.0.1:${cfg.port} after ${Date.now() - startedAt}ms`, "debug");
        return;
      }
    }
    throw new Error(`llama-server failed to start within ${STARTUP_TIMEOUT_MS}ms`);
  })();

  starting = ready;
  try {
    await ready;
  } catch (err) {
    if (proc === child) killAsr();
    throw err;
  } finally {
    if (starting === ready) starting = null;
  }
}

// Timeout scales with file size: 60s base + 60s per 5MB, capped at 5 min.
export function transcribeTimeoutForSize(bytes) {
  const extra = Math.floor((bytes || 0) / (5 * 1024 * 1024)) * 60000;
  return Math.min(60000 + extra, 300000);
}

// llama-server returns { text } for /v1/audio/transcriptions. Accept a few
// equivalent shapes so a compatible server build does not silently drop text.
export function extractTranscriptText(data) {
  const raw = data?.text ?? data?.transcription ?? data?.choices?.[0]?.message?.content;
  return typeof raw === "string" ? raw.trim() : "";
}

// Read a WAV file and return { text } or { error }. Never throws.
export async function transcribeFile(filePath, timeoutMs) {
  if (!fs.existsSync(filePath)) return { error: `Audio file not found: ${filePath}` };
  const size = fs.statSync(filePath).size;
  if (size <= 44) return { error: "Audio file is empty - no audio captured" };
  const timeout = timeoutMs || transcribeTimeoutForSize(size);

  try {
    await ensureAsr();
  } catch (err) {
    logger?.log("ASR", `Server failed: ${err.message}`, "error");
    return { error: `Qwen3-ASR server failed: ${err.message}` };
  }

  const startedAt = Date.now();
  try {
    const audio = await fs.promises.readFile(filePath);
    const form = new FormData();
    form.append("file", new Blob([audio], { type: "audio/wav" }), path.basename(filePath));
    form.append("model", "qwen3-asr");
    const resp = await fetch(`http://127.0.0.1:${cfg.port}/v1/audio/transcriptions`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(timeout),
    });
    if (!resp.ok) {
      const body = await resp.text();
      logger?.log("ASR", `HTTP ${resp.status}: ${body.slice(0, 500)}`, "error");
      let message = `Qwen3-ASR error ${resp.status}`;
      try {
        const err = JSON.parse(body);
        message = err?.error?.message || err?.error || message;
      } catch {}
      return { error: String(message) };
    }
    const text = extractTranscriptText(await resp.json());
    logger?.log("ASR", `Transcribed chars=${text.length} in ${Date.now() - startedAt}ms`, "debug");
    return { text };
  } catch (err) {
    logger?.log("ASR", `Request failed: ${err.message}`, "error");
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { error: `Transcription timed out (${Math.round(timeout / 1000)}s)` };
    }
    return { error: `Qwen3-ASR failed: ${err.message}` };
  }
}
