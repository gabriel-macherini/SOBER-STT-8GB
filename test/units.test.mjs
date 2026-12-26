// Unit tests for the pure helpers in lib/asr.js. Zero deps: node --test.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { configureAsr, asrFiles, extractTranscriptText, killAsr, transcribeTimeoutForSize } from "../lib/asr.js";
import { createFileLogger, localTimestamp } from "../lib/log.js";

describe("extractTranscriptText", () => {
  it("reads the llama-server { text } shape and trims it", () => {
    assert.equal(extractTranscriptText({ text: "  olá mundo  " }), "olá mundo");
  });
  it("accepts transcription and OpenAI-style content shapes", () => {
    assert.equal(extractTranscriptText({ transcription: "bonjour" }), "bonjour");
    assert.equal(extractTranscriptText({ choices: [{ message: { content: "hello" } }] }), "hello");
  });
  it("returns empty for missing or non-string payloads", () => {
    assert.equal(extractTranscriptText(null), "");
    assert.equal(extractTranscriptText({}), "");
    assert.equal(extractTranscriptText({ text: 42 }), "");
    assert.equal(extractTranscriptText({ text: "   " }), "");
  });
});

describe("transcribeTimeoutForSize", () => {
  it("uses a 60s base for small clips", () => {
    assert.equal(transcribeTimeoutForSize(0), 60000);
    assert.equal(transcribeTimeoutForSize(44), 60000);
    assert.equal(transcribeTimeoutForSize(5 * 1024 * 1024 - 1), 60000);
  });
  it("adds 60s per started 5 MB block", () => {
    assert.equal(transcribeTimeoutForSize(5 * 1024 * 1024), 120000);
    assert.equal(transcribeTimeoutForSize(10 * 1024 * 1024), 180000);
  });
  it("caps at 5 min for huge files", () => {
    assert.equal(transcribeTimeoutForSize(500 * 1024 * 1024), 300000);
  });
});

describe("configureAsr", () => {
  it("stores the configured paths and port", () => {
    const bin = path.join("C:", "runtime", "llama-server.exe");
    const model = path.join("C:", "runtime", "Qwen3-ASR-1.7B-Q8_0.gguf");
    const mmproj = path.join("C:", "runtime", "mmproj-Qwen3-ASR-1.7B-Q8_0.gguf");
    configureAsr({ llamaBin: bin, asrModel: model, asrMmproj: mmproj, asrPort: 8123, asrContext: 4096 });
    assert.deepEqual(asrFiles(), { llamaBin: bin, asrModel: model, asrMmproj: mmproj });
  });
  it("killAsr is a safe no-op when nothing is running", () => {
    assert.doesNotThrow(() => killAsr());
    assert.doesNotThrow(() => killAsr());
  });
});

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sober-log-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe("localTimestamp", () => {
  it("formats local wall-clock time with millis and UTC offset", () => {
    const date = new Date(2026, 11, 25, 14, 4, 5, 76);
    const { stamp, tz } = localTimestamp(date);
    assert.equal(stamp, "2026-12-25 14:04:05.076");
    const offsetMin = -date.getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const abs = Math.abs(offsetMin);
    const expected = `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
    assert.equal(tz, expected);
    assert.match(tz, /^UTC[+-]\d{2}:\d{2}$/);
  });
});

describe("createFileLogger", () => {
  it("writes level lines and gates debug behind the debug option", (t) => {
    const dir = tempDir(t);
    const logger = createFileLogger({ dir, file: "runner.log" });
    logger.info("BOOT", "started");
    logger.warn("REC", "no mic");
    logger.error("ASR", "boom");
    logger.debug("ASR", "hidden");
    const text = fs.readFileSync(path.join(dir, "runner.log"), "utf8");
    const lines = text.trim().split("\n");
    assert.equal(lines.length, 3);
    for (const line of lines) {
      assert.match(line, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} \[(info|warn|error)\] [A-Z]+: /);
    }
    assert.ok(lines[0].endsWith("[info] BOOT: started"));
    assert.ok(lines[1].endsWith("[warn] REC: no mic"));
    assert.ok(lines[2].endsWith("[error] ASR: boom"));
    assert.ok(!text.includes("hidden"));

    const verbose = createFileLogger({ dir, file: "debug.log", debug: true });
    verbose.debug("ASR", "shown");
    verbose.log("PIPE", "legacy-shaped", "warn");
    const dbg = fs.readFileSync(path.join(dir, "debug.log"), "utf8");
    assert.ok(dbg.includes("[debug] ASR: shown"));
    assert.ok(dbg.includes("[warn] PIPE: legacy-shaped"));
  });

  it("rotates to .1 .. .N at maxBytes and keeps the newest lines", (t) => {
    const dir = tempDir(t);
    const logger = createFileLogger({ dir, file: "runner.log", maxBytes: 120, maxBackups: 2 });
    for (let i = 1; i <= 10; i++) logger.info("ROT", `line-${i}`);
    assert.ok(fs.existsSync(path.join(dir, "runner.log")));
    assert.ok(fs.existsSync(path.join(dir, "runner.log.1")));
    assert.ok(fs.existsSync(path.join(dir, "runner.log.2")));
    assert.ok(!fs.existsSync(path.join(dir, "runner.log.3")));
    const current = fs.readFileSync(path.join(dir, "runner.log"), "utf8");
    const oldest = fs.readFileSync(path.join(dir, "runner.log.2"), "utf8");
    assert.ok(current.includes("line-10"));
    assert.ok(!current.includes("line-9"));
    assert.ok(oldest.includes("line-4\n"));
    assert.ok(!oldest.includes("line-3\n"));
  });

  it("creates missing directories and never throws when the log path is blocked", (t) => {
    const dir = tempDir(t);
    const nested = path.join(dir, "a", "b");
    const logger = createFileLogger({ dir: nested });
    logger.info("BOOT", "nested");
    assert.ok(fs.readFileSync(path.join(nested, "runner.log"), "utf8").includes("nested"));

    const blocker = path.join(dir, "blocked");
    fs.writeFileSync(blocker, "not a dir");
    const broken = createFileLogger({ dir: blocker });
    assert.doesNotThrow(() => broken.error("BOOT", "must not throw"));
  });
});
