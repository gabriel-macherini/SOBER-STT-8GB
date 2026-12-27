// Local Qwen3-ASR transcription through llama-server.
//
// One llama-server process, spawned on demand with the ASR GGUF and its audio
// projector (mmproj). The runner owns idle/lifecycle policy; this module only
// starts the server, transcribes a WAV through the OpenAI-compatible
// /v1/audio/transcriptions endpoint, and kills the process.

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STARTUP_TIMEOUT_MS = 30_000;
const HEALTH_TIMEOUT_MS = 800;
// Keep the tail of llama-server output so a failed start or crash can be
// logged with the CUDA/Vulkan/model error that caused it.
const OUTPUT_TAIL_MAX = 12_000;
// Built by tools/build-portable.ps1 next to runner.mjs. It puts llama-server
// in a Job Object so the server dies with this Node process, even on a crash.
const HELPER_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "llama-job.exe");

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function appendOutput(state, chunk) {
  state.tail += chunk.toString("utf8");
  if (state.tail.length > OUTPUT_TAIL_MAX) state.tail = state.tail.slice(-OUTPUT_TAIL_MAX);
}

function outputTail(state, maxChars = 6000) {
  const text = state.tail.trim();
  if (!text) return "(no llama-server output)";
  return text.length > maxChars ? `...${text.slice(-maxChars)}` : text;
}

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
let generation = 0;
const stopped = new WeakSet();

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

function waitForExit(child, timeoutMs) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.off("exit", onExit);
      child.off("error", onError);
      resolve(ok);
    };
    const onExit = () => done(true);
    const onError = () => done(true);
    const timer = setTimeout(() => done(false), timeoutMs);
    child.once("exit", onExit);
    child.once("error", onError);
  });
}

// Ends a llama-server we own. In helper mode closing stdin makes llama-job.exe
// terminate the Job Object; the forced kill is only a fallback if it hangs.
// In direct mode (helper missing) SIGTERM/SIGKILL hit llama-server itself.
function stopChild(child) {
  if (!child || stopped.has(child)) return;
  stopped.add(child);
  if (proc === child) proc = null;
  logger?.log("ASR", "Killing llama-server", "debug");
  try {
    if (child.stdin && !child.stdin.destroyed) child.stdin.end();
    else child.kill("SIGTERM");
  } catch {}
  const force = setTimeout(() => {
    try {
      child.kill("SIGKILL");
    } catch {}
  }, 2000);
  force.unref?.();
}

export function killAsr() {
  generation += 1;
  starting = null;
  const child = proc;
  if (child) stopChild(child);
}

// Returns the processes listening on asrPort. On Windows, a listener whose
// ExecutablePath matches our configured llama-server is an orphan we may kill;
// anything else is foreign and must never be touched.
function listAsrPortOwners() {
  if (process.platform !== "win32") return [];
  const script = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$port = [int]$env:SOBER_ASR_PORT",
    "$target = [IO.Path]::GetFullPath($env:SOBER_ASR_BIN)",
    "$seen = @{}",
    "$conns = @()",
    "try { $conns = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction Stop) } catch {}",
    "foreach ($c in $conns) {",
    "  $procId = [int]$c.OwningProcess",
    "  if ($procId -le 0 -or $seen.ContainsKey($procId)) { continue }",
    "  $seen[$procId] = $true",
    "  $path = ''",
    "  try { $path = [string](Get-CimInstance Win32_Process -Filter ('ProcessId=' + $procId) -ErrorAction Stop).ExecutablePath } catch {}",
    "  $owned = $false",
    "  if ($path) { try { $owned = [IO.Path]::GetFullPath($path).Equals($target, [StringComparison]::OrdinalIgnoreCase) } catch {} }",
    "  if ($owned) { Write-Output ('owned|' + $procId) } else { Write-Output ('foreign|' + $procId) }",
    "}",
    "exit 0",
  ].join("\n");
  const env = { ...process.env, SOBER_ASR_PORT: String(cfg.port), SOBER_ASR_BIN: path.resolve(cfg.bin) };
  let out;
  try {
    out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      encoding: "utf8",
      timeout: 12_000,
      windowsHide: true,
      env,
    });
  } catch (err) {
    throw new Error(`Could not inspect ASR port ${cfg.port}: ${err.message}`);
  }
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [kind, pid] = line.split("|");
      return { owned: kind === "owned", pid: Number(pid) };
    })
    .filter((owner) => Number.isInteger(owner.pid) && owner.pid > 0);
}

// make sure asrPort is free before spawning: kill only leftover llama-server
// processes from this install, and refuse to run if anything else owns the port.
async function clearAsrPort() {
  const signalled = new Set();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const owners = listAsrPortOwners();
    if (!owners.length) return;
    const foreign = owners.find((owner) => !owner.owned);
    if (foreign) {
      throw new Error(`ASR port ${cfg.port} is already in use by another process (pid ${foreign.pid})`);
    }
    for (const owner of owners) {
      if (signalled.has(owner.pid)) continue;
      signalled.add(owner.pid);
      logger?.warn("ASR", `Stopping orphan llama-server pid=${owner.pid} on port ${cfg.port}`);
      try {
        process.kill(owner.pid, "SIGKILL");
      } catch (err) {
        if (err?.code !== "ESRCH") {
          logger?.warn("ASR", `Could not stop orphan pid=${owner.pid}: ${err.message}`);
        }
      }
    }
    await delay(150);
  }
  throw new Error(`ASR port ${cfg.port} is still in use after stopping orphan llama-server`);
}

async function startSequence() {
  const gen = generation;
  const previous = proc;
  if (previous) {
    logger?.warn("ASR", "Owned llama-server is not healthy; restarting it");
    stopChild(previous);
    await waitForExit(previous, 3000);
  }
  if (gen !== generation) throw new Error("llama-server startup cancelled");
  await clearAsrPort();
  if (gen !== generation) throw new Error("llama-server startup cancelled");

  const args = serverArgs();
  const helper = HELPER_PATH;
  const useHelper = fs.existsSync(helper);
  logger?.info("ASR", `Spawning llama-server on 127.0.0.1:${cfg.port}`);
  if (!useHelper) {
    logger?.warn("ASR", `Job Object helper not found (${helper}); starting llama-server directly`);
  } else {
    logger?.debug("ASR", `Using Job Object helper ${helper}`);
  }
  const child = useHelper
    ? spawn(helper, [cfg.bin, ...args], {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        cwd: path.dirname(cfg.bin),
      })
    : spawn(cfg.bin, args, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        cwd: path.dirname(cfg.bin),
      });
  proc = child;
  if (child.stdin) child.stdin.on("error", () => {});
  const output = { tail: "" };

  child.stdout.on("data", (data) => {
    appendOutput(output, data);
    logger?.debug("ASR", `stdout: ${data.toString().trim().slice(0, 400)}`);
  });
  child.stderr.on("data", (data) => {
    appendOutput(output, data);
    logger?.debug("ASR", `stderr: ${data.toString().trim().slice(0, 400)}`);
  });
  child.on("exit", (code, signal) => {
    const expected = stopped.has(child) || code === 0 || (code === null && signal === null);
    const detail = `code=${code}${signal ? ` signal=${signal}` : ""}`;
    if (expected) {
      logger?.debug("ASR", `llama-server exited ${detail}`);
    } else {
      logger?.error("ASR", `llama-server exited unexpectedly ${detail}\n${outputTail(output)}`);
    }
    if (proc === child) proc = null;
  });
  child.on("error", (err) => {
    logger?.error("ASR", `llama-server spawn error: ${err.message}\n${outputTail(output)}`);
    if (proc === child) proc = null;
  });

  const startedAt = Date.now();
  const ready = (async () => {
    while (Date.now() - startedAt < STARTUP_TIMEOUT_MS) {
      await delay(400);
      if (proc !== child) throw new Error("llama-server stopped during startup");
      if (await isAlive(600)) {
        logger?.info("ASR", `Ready on 127.0.0.1:${cfg.port} after ${Date.now() - startedAt}ms`);
        logger?.debug("ASR", `llama-server startup output:\n${outputTail(output, 3000)}`);
        return;
      }
    }
    logger?.error(
      "ASR",
      `llama-server failed to start within ${STARTUP_TIMEOUT_MS}ms\n${outputTail(output)}`,
    );
    throw new Error(`llama-server failed to start within ${STARTUP_TIMEOUT_MS}ms`);
  })();

  try {
    await ready;
  } catch (err) {
    if (proc === child) stopChild(child);
    throw err;
  }
}

export async function ensureAsr() {
  if (!cfg.bin || !fs.existsSync(cfg.bin)) throw new Error(`llama-server not found: ${cfg.bin}`);
  if (!cfg.model || !fs.existsSync(cfg.model)) throw new Error(`Model not found: ${cfg.model}`);
  if (!cfg.mmproj || !fs.existsSync(cfg.mmproj)) {
    throw new Error(`mmproj not found: ${cfg.mmproj}`);
  }

  if (starting) return starting;
  // Only trust a healthy server when we still hold the process that owns it.
  // A healthy orphan on asrPort is cleaned up by startSequence before spawning.
  if (proc && (await isAlive(600))) return;
  if (starting) return starting;

  const run = startSequence();
  starting = run;
  try {
    await run;
  } finally {
    if (starting === run) starting = null;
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
    logger?.error("ASR", `Server failed: ${err.message}`);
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
      logger?.error("ASR", `HTTP ${resp.status}: ${body.slice(0, 1000)}`);
      let message = `Qwen3-ASR error ${resp.status}`;
      try {
        const err = JSON.parse(body);
        message = err?.error?.message || err?.error || message;
      } catch {}
      return { error: String(message) };
    }
    const text = extractTranscriptText(await resp.json());
    logger?.info("ASR", `Transcribed chars=${text.length} in ${Date.now() - startedAt}ms`);
    return { text };
  } catch (err) {
    const elapsed = Date.now() - startedAt;
    logger?.error("ASR", `Request failed after ${elapsed}ms: ${err.message}`);
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { error: `Transcription timed out (${Math.round(timeout / 1000)}s)` };
    }
    return { error: `Qwen3-ASR failed: ${err.message}` };
  }
}
