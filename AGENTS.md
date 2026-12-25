# AGENTS.md - SOBER-STT-8GB

Guidelines for AI agents working in this repository.

## Architecture

Two processes, each simple:

- `voice-tray.ahk` (AutoHotkey v2) - tray icon, CapsLock gesture
  (double-tap-and-hold, `~` passthrough so CapsLock stays native; short
  double-tap or Esc-while-recording cancels), wave overlay (child-window
  bars, color per phase, centered on the mouse monitor), runner lifecycle,
  token loading (`sober-stt.token`), toggles in `%APPDATA%\SOBER-STT-8GB`.
  Singleton via `#SingleInstance`. Includes `locale.ahk` (never put a
  space before `;` inside a string).
- `runner.mjs` (Node 22, ESM, no deps) - HTTP API on `127.0.0.1:8791`
  (loopback only + per-boot `X-SOBER-Token` + Host/Origin checks),
  spawns `rec-host.ps1`, calls `lib/asr.js`. `/stop` is async: returns
  `{started, seq}` at once, result via `GET /result?seq=N`, so the AHK
  thread never blocks and the overlay keeps repainting through the phases.
  Endpoints: `/start`, `/stop`, `/result`, `/last`, `/cancel`, `/kill`,
  `/warm`, `/health`.
- `lib/asr.js` - one `llama-server` (Qwen3-ASR GGUF + audio projector
  `--mmproj`), spawned on demand on `asrPort` with `-c asrContext`, flags
  probed per binary. Exposes `configureAsr`, `asrFiles`, `ensureAsr`,
  `killAsr`, `transcribeFile`, `transcribeTimeoutForSize`,
  `extractTranscriptText`. `POST /v1/audio/transcriptions` returns `{text}`.
- `rec-host.ps1` - persistent winmm recorder. Compiles the C# once, then
  takes one JSON object per line over stdin
  (`{"cmd":"start","wav":"...","level":"..."}` / `{"cmd":"stop"}` /
  `{"cmd":"quit"}`; legacy plain lines still accepted). Also publishes mic
  peak (0-100) per ~100 ms buffer for the overlay.

## Key invariants

- Machine paths come from `config.json`, optionally overridden by
  `config.local.json` (gitignored, never committed). The tray honors both
  for `runnerPort`. No hardcoded machine paths.
- Runtime state lives in `%APPDATA%\SOBER-STT-8GB` (warm/locale/token),
  never next to the script. Temp files
  (`sober-stt.wav/.level/.phase/.last.json/.log`) live in `tmpDir`
  (`%TEMP%` by default); the WAV is deleted after every pipeline.
- No LLM normalizer, no chunking, no model switching: the transcript from
  Qwen3-ASR is pasted as-is, except for deterministic PT-BR and English number
  formatting (`lib/numbers.js`: spelled-out cardinals to digits, "N por cento"
  / "N percent" to "N%", decimal words to separators). Articles stay words
  ("um evento", "a report"), quantities become digits ("um dia antes",
  "two weeks"). Don't reintroduce a second model without an explicit request.
  List formatting from 1.0.6 (LLM normalizer) is gone on purpose; losing
  lists and the heavier English VRAM were accepted because Qwen3 quality is
  better.
- Roadmap: next step is streaming dictation (text appears while speaking),
  then a self-editing stream that corrects itself if feasible.
- Never `await` the ASR pre-warm in `/start`, and always `.catch()` it: an
  unhandled rejection kills Node and takes the recorder host down.
- Idle = zero VRAM: 60 s idle kill when cold, or persisted warm mode that
  keeps the server loaded.
- `version.txt` is the version source of truth; `tools/check-version.mjs`
  enforces installer AppVersion == CHANGELOG == `docs/building.md` example ==
  `APPVER` + exe resource, and LF line endings in shipped files.
- Overlay/label colors and gesture timings are constants at the top of
  `voice-tray.ahk`.

## Verify

```powershell
npm test            # unit tests (node --test, no deps)
npm run check       # node --check + version drift check
& "C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe" /ErrorStdOut /Validate voice-tray.ahk
$tok = Get-Content $env:TEMP\sober-stt.token -Raw
(Invoke-WebRequest http://127.0.0.1:8791/health -Headers @{'X-SOBER-Token'=$tok.Trim()} -UseBasicParsing).Content
```
