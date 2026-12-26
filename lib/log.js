// Local file logger for SOBER-STT diagnostics.
//
// Writes local-time lines to <dir>/<file> and rotates to <file>.1 ..
// <file>.N when the active file reaches maxBytes. Logging must never throw
// into the pipeline, and callers must never pass transcripts, clipboard text,
// tokens or audio.
import fs from "node:fs";
import path from "node:path";

const pad = (n, width = 2) => String(n).padStart(width, "0");

// Local wall-clock timestamp plus its UTC offset, e.g.
// { stamp: "2026-12-25 14:44:19.176", tz: "UTC-03:00" }.
export function localTimestamp(date = new Date()) {
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const tz = `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
  const stamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.` +
    pad(date.getMilliseconds(), 3);
  return { stamp, tz };
}

function rotateIfNeeded(file, maxBytes, maxBackups) {
  try {
    if (!fs.existsSync(file) || fs.statSync(file).size < maxBytes) return;
    if (maxBackups <= 0) {
      fs.rmSync(file, { force: true });
      return;
    }
    for (let i = maxBackups - 1; i >= 1; i--) {
      const src = `${file}.${i}`;
      const dst = `${file}.${i + 1}`;
      if (!fs.existsSync(src)) continue;
      fs.rmSync(dst, { force: true });
      fs.renameSync(src, dst);
    }
    const first = `${file}.1`;
    fs.rmSync(first, { force: true });
    fs.renameSync(file, first);
  } catch {}
}

// Returns { info, warn, error, debug, log, file }. `log(scope, message, level)`
// mirrors the runner's historical logger signature.
export function createFileLogger({
  dir,
  file = "runner.log",
  maxBytes = 1024 * 1024,
  maxBackups = 3,
  debug = false,
  echo = false,
} = {}) {
  if (!dir) throw new Error("createFileLogger: dir is required");
  const filePath = path.join(dir, file);

  const write = (level, scope, message) => {
    if (level === "debug" && !debug) return;
    const { stamp } = localTimestamp();
    const text = `${stamp} [${level}] ${scope}: ${message}\n`;
    try {
      rotateIfNeeded(filePath, maxBytes, maxBackups);
      try {
        fs.appendFileSync(filePath, text);
      } catch {
        fs.mkdirSync(dir, { recursive: true });
        fs.appendFileSync(filePath, text);
      }
    } catch {}
    if (echo) {
      try {
        console.log(text.trimEnd());
      } catch {}
    }
  };

  return {
    file: filePath,
    info: (scope, message) => write("info", scope, message),
    warn: (scope, message) => write("warn", scope, message),
    error: (scope, message) => write("error", scope, message),
    debug: (scope, message) => write("debug", scope, message),
    log: (scope, message, level = "debug") => write(level, scope, message),
  };
}
