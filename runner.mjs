// Standalone SOBER-STT runner.
//
// Exposes the local Qwen3-ASR pipeline over a tiny loopback HTTP API, so the
// AHK tray app can drive it from any focused window.
//
//   POST /start            start recording (+ pre-warm the ASR server)
//   POST /stop             stop + transcribe (async: returns {started, seq}
//                          immediately; poll /result?seq=N)
//   GET  /result?seq=N     dictation result ({done, ok, error, text})
//   GET  /last             last dictation ({text, error})
//   POST /cancel           cancel the current recording
//   POST /kill             kill llama-server (free VRAM/RAM)
//   POST /warm {enabled}   keep the model loaded, or restore the idle kill
//   GET  /health           { ok, recording, processing, warm, phase, deps }
//
// Recording uses a persistent PowerShell host (rec-host.ps1) that compiles the
// winmm recorder once. Spawning rec.ps1 per dictation cost ~1.2s and clipped the
// start of speech; the host brings that down to a few ms.
//
// Model lifecycle: lib/asr.js spawns llama-server (Qwen3-ASR + mmproj) on
// demand. Cold mode kills it 60 s after the last use; warm mode keeps it up.

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { configureAsr, asrFiles, ensureAsr, killAsr, transcribeFile } from "./lib/asr.js";
import { normalizeNumbers } from "./lib/numbers.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Machine config: config.json (installer layout, relative paths) optionally
// overridden by config.local.json (dev machines, gitignored).
function resolvePath(value) {
  if (!value) return value;
  const expanded = String(value).replace(/%([^%]+)%/g, (_, name) => process.env[name] || `%${name}%`);
  return path.isAbsolute(expanded) ? expanded : path.join(ROOT, expanded);
}

function loadConfig() {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8"));
  try {
    const local = JSON.parse(fs.readFileSync(path.join(ROOT, "config.local.json"), "utf8"));
    return { ...base, ...local };
  } catch {
    return base;
  }
}
const CONFIG = loadConfig();

const PORT = CONFIG.runnerPort || 8791;
const IDLE_KILL_MS = 60_000;
const REC_HOST = fileURLToPath(new URL("./rec-host.ps1", import.meta.url));

const TMP_DIR = resolvePath(CONFIG.tmpDir || "") || os.tmpdir();
const WAV_PATH = path.join(TMP_DIR, "sober-stt.wav");
const LEVEL_PATH = path.join(TMP_DIR, "sober-stt.level");
const PHASE_PATH = path.join(TMP_DIR, "sober-stt.phase");
const LAST_PATH = path.join(TMP_DIR, "sober-stt.last.json");
const LOG_PATH = path.join(TMP_DIR, "sober-stt.log");

const logger = {
  log(scope, message, level = "debug") {
    if (level === "debug" && !process.env.VOICE_DEBUG) return;
    console.log(`[${level}] ${scope}: ${message}`);
  },
};

// The packaged tray starts the runner hidden, so stdout is lost. Mirror it
// to %TEMP%/sober-stt.log for bug reports (fresh file past 512 KB).
try {
  if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > 512 * 1024) fs.unlinkSync(LOG_PATH);
} catch {}
for (const m of ["log", "warn", "error"]) {
  const orig = console[m].bind(console);
  console[m] = (...a) => {
    orig(...a);
    try {
      const ts = new Date().toISOString().slice(11, 23);
      fs.appendFileSync(LOG_PATH, `${ts} ` + a.map((x) => String(x)).join(" ") + "\n");
    } catch {}
  };
}

configureAsr(
  {
    llamaBin: resolvePath(CONFIG.llamaBin),
    asrModel: resolvePath(CONFIG.asrModel),
    asrMmproj: resolvePath(CONFIG.asrMmproj),
    asrPort: CONFIG.asrPort || 8080,
    asrContext: CONFIG.asrContext || 8192,
  },
  logger,
);

// Loopback API auth: per-boot token so a web page can't drive the mic. The tray
// app reads it from the state dir (or tmpDir) and sends it as X-SOBER-Token on
// every request (a custom header forces a CORS preflight, which a simple
// <form>/fetch from a page can't pass). The file is written only once the port
// is ours and removed only when it still holds our token: a runner that lost
// the bind race must never clobber (or delete) the token of the runner that
// owns the port, or the tray would be locked out of a live runner.
const TOKEN = crypto.randomBytes(24).toString("hex");
function stateDir() {
  const base = process.env.APPDATA || path.join(os.homedir(), ".config");
  return path.join(base, "SOBER-STT-8GB");
}
function tokenPaths() {
  return [...new Set([TMP_DIR, stateDir()])].map((dir) => path.join(dir, "sober-stt.token"));
}
function writeTokenFile() {
  for (const p of tokenPaths()) {
    try {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, TOKEN);
    } catch {}
  }
}
function removeTokenFile() {
  for (const p of tokenPaths()) {
    try {
      if (fs.readFileSync(p, "utf8") === TOKEN) fs.unlinkSync(p);
    } catch {}
  }
}

// Last pipeline results by seq, so the tray app can poll without blocking.
const RESULTS = new Map();
let pipelineSeq = 0;

// Last dictation output for debugging (privacy: "keepLastJson": false).
function writeLast(payload) {
  if (CONFIG.keepLastJson === false) return;
  try {
    fs.writeFileSync(LAST_PATH, JSON.stringify(payload));
  } catch {}
}

// The last dictation WAV is useless once transcribed: delete it so the
// microphone's latest audio never sits in %TEMP%.
function dropWav() {
  try {
    fs.unlinkSync(WAV_PATH);
  } catch {}
}

// recording -> transcribing -> idle
let phase = "idle";
function writePhase(value) {
  phase = value;
  try {
    fs.writeFileSync(PHASE_PATH, value);
  } catch {}
}

let processing = false;
let recording = false;
let warm = false;
let idleTimer = null;

// ---- Recorder host ---------------------------------------------------------
let hostProc = null;
let hostReady = null;
let hostBuffer = "";
const hostPending = [];

// PowerShell 7 (pwsh) is not inbox on Win10/11; fall back to Windows
// PowerShell 5.1 (powershell.exe), which covers both uses (host + SendKeys).
let _psBin = null;
function psBin() {
  if (_psBin) return _psBin;
  if (process.platform !== "win32") {
    _psBin = "pwsh";
    return _psBin;
  }
  try {
    execFileSync("where", ["pwsh"], { stdio: "ignore" });
    _psBin = "pwsh";
  } catch {
    _psBin = "powershell.exe";
  }
  return _psBin;
}

function dropHost(e) {
  if (e) logger.log("VOICE", `recorder host error: ${e.message}`, "warn");
  try {
    hostProc?.kill();
  } catch {}
  hostProc = null;
  hostReady = null;
  recording = false;
  while (hostPending.length) {
    const resolve = hostPending.shift();
    try {
      resolve("err host-error");
    } catch {}
  }
}

function ensureHost() {
  if (hostProc) return hostReady;
  // Fresh Windows clients block .ps1 execution by default (Restricted policy),
  // which killed the recorder host on first install. Bypass applies to this
  // child process only; it changes nothing machine-wide.
  hostProc = spawn(psBin(), ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", REC_HOST], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  hostProc.stdout.setEncoding("utf8");
  hostProc.stderr.setEncoding("utf8");
  hostProc.stdout.on("data", (chunk) => {
    hostBuffer += chunk;
    let idx;
    while ((idx = hostBuffer.indexOf("\n")) >= 0) {
      const line = hostBuffer.slice(0, idx).trim();
      hostBuffer = hostBuffer.slice(idx + 1);
      if (!line) continue;
      const resolve = hostPending.shift();
      if (resolve) resolve(line);
    }
  });
  hostProc.stderr.on("data", (data) => logger.log("REC", String(data).trim(), "warn"));
  hostProc.on("error", dropHost);
  // A dead host must not leave commands hanging until the 15 s timeout.
  hostProc.on("exit", () => dropHost());
  hostReady = new Promise((resolve) => hostPending.push(resolve));
  return hostReady;
}

function hostCmd(line) {
  return new Promise((resolve, reject) => {
    if (!hostProc) return reject(new Error("recorder host not running"));
    const entry = (response) => {
      clearTimeout(timer);
      resolve(response);
    };
    const timer = setTimeout(() => {
      const i = hostPending.indexOf(entry);
      if (i >= 0) hostPending.splice(i, 1);
      reject(new Error("recorder host timeout"));
    }, 15000);
    hostPending.push(entry);
    hostProc.stdin.write(line + "\n");
  });
}

// ---- Model lifecycle -------------------------------------------------------
function clearIdle() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

// Cold mode: drop llama-server 1 min after the last use. Warm mode: leave it up.
function scheduleIdleKill() {
  clearIdle();
  if (warm) return;
  idleTimer = setTimeout(() => {
    logger.log("ASR", "Idle timeout - killing llama-server", "debug");
    killAsr();
  }, IDLE_KILL_MS);
  idleTimer.unref?.();
}

// ---- Pipeline --------------------------------------------------------------
// Runs in the background: /stop returns {started, seq} immediately so the AHK
// overlay keeps repainting while the phase changes.
async function runPipeline(seq) {
  processing = true;
  const done = (payload) => {
    RESULTS.set(seq, { seq, done: true, ...payload });
    if (RESULTS.size > 5) RESULTS.delete(RESULTS.keys().next().value);
    // One line per dictation in %TEMP%/sober-stt.log: the cause of a failure
    // (no-speech, ASR error) is what bug reports need.
    logger.log(
      "PIPE",
      `seq=${seq} ok=${payload.ok} error=${payload.error || "-"} chars=${(payload.text || "").length}`,
      "info",
    );
    processing = false;
    writePhase("idle");
    dropWav();
    scheduleIdleKill();
  };
  try {
    await hostCmd(JSON.stringify({ cmd: "stop" })); // finalizes the WAV before we transcribe
    recording = false;

    writePhase("transcribing");
    const result = await transcribeFile(WAV_PATH);

    if (result?.error) {
      writeLast({ text: null, error: result.error });
      return done({ ok: false, error: result.error });
    }
    const raw = result?.text || "";
    if (!raw) {
      writeLast({ text: null, error: "no-speech" });
      return done({ ok: false, error: "no-speech" });
    }

    // Spelled-out PT/EN numbers -> digits ("dois mil e vinte e seis" -> "2026", "twenty three" -> "23").
    const text = normalizeNumbers(raw);
    writeLast({ text, error: null });
    done({ ok: true, text });
  } catch (e) {
    writeLast({ text: null, error: e.message });
    done({ ok: false, error: e.message });
  }
}

function readBody(req, limit = 100 * 1024) {
  return new Promise((resolve) => {
    let data = "";
    let size = 0;
    let tooBig = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      // Over the cap: drain without accumulating (bounded memory) and
      // answer 413 on end. No destroy(): the socket must stay open to
      // deliver the response.
      if (size > limit) {
        tooBig = true;
        return;
      }
      if (!tooBig) data += chunk;
    });
    req.on("end", () => {
      if (tooBig) return resolve({ __tooBig: true });
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function send(res, code, payload) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

// First-boot diagnosis: the installer guarantees these files, but a manual
// copy may miss them. Surfaced in /health so the tray app (or a user with
// curl) can say exactly what is missing.
function checkDeps() {
  const files = asrFiles();
  const missing = Object.entries(files)
    .filter(([, p]) => !p || !fs.existsSync(p))
    .map(([k]) => k);
  return { ok: missing.length === 0, missing };
}

const server = http.createServer(async (req, res) => {
  const reqPath = new URL(req.url, "http://127.0.0.1").pathname;
  const method = req.method;

  try {
    // Loopback alone doesn't stop a web page (CORS blocks reading, not
    // sending). Require the loopback host, no Origin, and the per-boot token.
    // Brackets first: splitting "[::1]:8791" on ":" would leave "[".
    let host = String(req.headers.host || "").toLowerCase();
    const br = host.match(/^\[(.+)\](?::\d+)?$/);
    host = (br ? br[1] : host.split(":")[0]).replace(/^\[|\]$/g, "");
    if (!["127.0.0.1", "localhost", "::1"].includes(host))
      return send(res, 403, { ok: false, error: "bad-host" });
    if (req.headers.origin) return send(res, 403, { ok: false, error: "origin-denied" });
    if (req.headers["x-sober-token"] !== TOKEN)
      return send(res, 403, { ok: false, error: "bad-token" });

    if (method === "GET" && reqPath === "/health") {
      return send(res, 200, { ok: true, recording, processing, warm, phase, tmpDir: TMP_DIR, deps: checkDeps() });
    }
    if (method === "GET" && reqPath === "/last") {
      try {
        return send(res, 200, { ok: true, ...JSON.parse(fs.readFileSync(LAST_PATH, "utf8")) });
      } catch {
        return send(res, 404, { ok: false, error: "no-last" });
      }
    }
    if (method === "POST" && reqPath === "/start") {
      if (recording || processing) return send(res, 200, { ok: true, recording });
      await ensureHost();
      // A host "err ..." reply is a failed start, not a recording.
      const started = await hostCmd(JSON.stringify({ cmd: "start", wav: WAV_PATH, level: LEVEL_PATH }));
      if (!String(started).startsWith("ok")) return send(res, 500, { ok: false, error: String(started) });
      recording = true;
      writePhase("recording");
      // Pre-warm Qwen3-ASR while the user speaks, hiding the cold load.
      // Fire-and-forget (never await).
      void ensureAsr().catch((e) => logger.log("VOICE", `pre-warm ASR failed: ${e.message}`, "warn"));
      return send(res, 200, { ok: true, recording: true });
    }
    if (method === "POST" && reqPath === "/stop") {
      if (processing) return send(res, 200, { ok: false, error: "busy" });
      if (!recording) return send(res, 200, { ok: false, error: "not-recording" });
      pipelineSeq += 1;
      const seq = pipelineSeq;
      RESULTS.set(seq, { seq, done: false });
      void runPipeline(seq);
      return send(res, 200, { ok: true, started: true, seq });
    }
    if (method === "GET" && reqPath === "/result") {
      const seq = Number(new URL(req.url, "http://127.0.0.1").searchParams.get("seq"));
      const r = RESULTS.get(seq);
      if (!r) return send(res, 404, { ok: false, error: "unknown-seq" });
      return send(res, 200, { ok: true, ...r });
    }
    if (method === "POST" && reqPath === "/cancel") {
      if (recording) {
        await hostCmd(JSON.stringify({ cmd: "stop" }));
        recording = false;
        dropWav();
      }
      writePhase("idle");
      scheduleIdleKill();
      return send(res, 200, { ok: true, cancelled: true });
    }
    if (method === "POST" && reqPath === "/kill") {
      clearIdle();
      killAsr();
      return send(res, 200, { ok: true });
    }
    if (method === "POST" && reqPath === "/warm") {
      const body = await readBody(req);
      if (body.__tooBig) return send(res, 413, { ok: false, error: "body-too-big" });
      warm = Boolean(body.enabled);
      if (warm) {
        clearIdle();
        void ensureAsr().catch((e) => logger.log("VOICE", `warm ASR failed: ${e.message}`, "warn"));
      } else {
        scheduleIdleKill();
      }
      return send(res, 200, { ok: true, warm });
    }
    return send(res, 404, { ok: false, error: "not-found" });
  } catch (e) {
    return send(res, 500, { ok: false, error: e.message });
  }
});

server.on("error", (e) => {
  console.error(`voice-runner error: ${e.message}`);
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  writeTokenFile(); // we own the port now, so this token is the live one
  console.log(`voice-runner listening on http://127.0.0.1:${PORT}`);
  // Warm the recorder host now so the first dictation doesn't pay the compile cost.
  writePhase("idle");
  ensureHost().catch((e) => logger.log("VOICE", `recorder host failed: ${e.message}`, "warn"));
});

function shutdown() {
  clearIdle();
  killAsr();
  removeTokenFile();
  if (hostProc) {
    try {
      hostProc.stdin.write("quit\n");
    } catch {}
    try {
      hostProc.kill();
    } catch {}
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
