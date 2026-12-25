// Unit tests for the pure helpers in lib/asr.js. Zero deps: node --test.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { configureAsr, asrFiles, extractTranscriptText, killAsr, transcribeTimeoutForSize } from "../lib/asr.js";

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
