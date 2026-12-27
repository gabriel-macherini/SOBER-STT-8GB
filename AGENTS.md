# AGENTS.md - SOBER-STT-8GB

Guidelines for AI agents working in this repository.

## Architecture

Two main processes plus a tiny Job Object helper:

- `voice-tray.ahk` (AutoHotkey v2) - tray icon, CapsLock gesture
  (double-tap-and-hold, `~` passthrough so CapsLock stays native; short
  double-tap or Esc-while-recording cancels), wave overlay (child-window
  bars, color per phase, centered on the mouse monitor), runner lifecycle,
  token loading (`sober-stt.token`), toggles in `%APPDATA%\SOBER-STT-8GB`,
  local `tray.log`, Help window with GitHub/issue links, **Export
  diagnostics** and **Open logs folder**. Singleton via `#SingleInstance`.
  Includes `locale.ahk` (never put a space before `;` inside a string).
- `runner.mjs` (Node 22, ESM, no deps) - HTTP API on `127.0.0.1:8791`
  (loopback only + per-boot `X-SOBER-Token` + Host/Origin checks),
  spawns `rec-host.ps1`, calls `lib/asr.js`, logs to
  `%APPDATA%\SOBER-STT-8GB\logs\runner.log`. `/stop` is async: returns
  `{started, seq}` at once, result via `GET /result?seq=N`, so the AHK
  thread never blocks and the overlay keeps repainting through the phases.
  Endpoints: `/start`, `/stop`, `/result`, `/last`, `/cancel`, `/kill`,
  `/warm`, `/health`.
- `lib/log.js` - dependency-free local logger (`localTimestamp`,
  `createFileLogger`): local date/time, info/warn/error always on, debug
  only when `VOICE_DEBUG` is set, 1 MB rotation with 3 backups, never throws.
  Never log transcripts, clipboard, audio or tokens.
- `lib/asr.js` - one `llama-server` (Qwen3-ASR GGUF + audio projector
  `--mmproj`), spawned on demand on `asrPort` with `-c asrContext`, flags
  probed per binary. Exposes `configureAsr`, `asrFiles`, `ensureAsr`,
  `killAsr`, `transcribeFile`, `transcribeTimeoutForSize`,
  `extractTranscriptText`. `POST /v1/audio/transcriptions` returns `{text}`.
  Keeps a 12 KB output tail and logs spawn/ready/transcribe/error lines
  (with the `llama-server` tail on unexpected exit, startup timeout or API
  error). Starts `llama-job.exe <llamaBin> ...args` (stdin pipe kept open;
  closing it ends llama-server) and falls back to a direct spawn with a
  warning if the helper is missing. A healthy server is reused only when
  `proc` is owned; before spawning it checks listeners on `asrPort`, kills
  only orphans whose executable path matches `cfg.bin`, and throws if a
  foreign process owns the port.
- `llama-job.exe` (built from `tools/llama-job.cs` by
  `tools/build-portable.ps1` with the .NET Framework `csc.exe`) - runs
  `llama-server.exe` in a Job Object with `KILL_ON_JOB_CLOSE`, relays
  stdout/stderr, and on stdin EOF (runner exit, crash or force-kill) calls
  `TerminateJobObject` so the server cannot stay behind holding VRAM or the
  ASR port.
- `installer/sober-stt.iss` + `installer/downloads.json` +
  `tools/build-installer.ps1` - Inno Setup 6.4+ installer. `downloads.json`
  tags each item with a backend (`cuda124`, `cuda135`, `vulkan`) or none
  (shared models); the wizard downloads only the selected backend into
  `bin\_pending` and extracts with `{sys}\tar.exe` (not PowerShell
  `Expand-Archive`, which breaks when PS 7's module is first on
  `PSModulePath`). GPU detection calls 64-bit `nvidia-smi` via
  `{sysnative}` + `ExecAndCaptureOutput` with WMI fallback for AMD/Intel.
  The chosen backend is stored in `bin\llama\.backend`; a missing marker
  plus the 1.2.0 CUDA 12.4 files counts as `cuda124`. `StopInstalledLlama`
  (WMI `Win32_Process`, exact `{app}\bin\llama\llama-server.exe` path,
  `taskkill /F /PID`, wait/verify) runs at `ssInstall` and again before a
  switch; never use global `taskkill /IM`. Switching backends wipes
  `bin\llama`, aborts with `BackendBusy` if removal fails, then extracts.
  The installer writes `%APPDATA%\SOBER-STT-8GB\hardware.txt` and seeds
  `locale`.
- `rec-host.ps1` - persistent winmm recorder. Compiles the C# once, then
  takes one JSON object per line over stdin
  (`{"cmd":"start","wav":"...","level":"..."}` / `{"cmd":"stop"}` /
  `{"cmd":"quit"}`; legacy plain lines still accepted). Also publishes mic
  peak (0-100) per ~100 ms buffer for the overlay.

## Key invariants

- Machine paths come from `config.json`, optionally overridden by
  `config.local.json` (gitignored, never committed). The tray honors both
  for `runnerPort`. No hardcoded machine paths.
- Runtime state lives in `%APPDATA%\SOBER-STT-8GB` (warm/locale/token,
  `hardware.txt`, `logs\{runner,tray}.log`, `exports\sober-stt-diagnostics-*.txt`),
  never next to the script. Temp files
  (`sober-stt.wav/.level/.phase/.last.json/.token`) live in `tmpDir`
  (`%TEMP%` by default); the WAV is deleted after every pipeline.
- Local logs are always on at info level, rotated at 1 MB with 3 backups;
  `VOICE_DEBUG` only adds debug detail. No telemetry and never upload
  anything silently. Logs and diagnostics exports must never contain
  transcripts, clipboard contents, audio or tokens; the export is a local
  UTF-8 file, copied path + Explorer reveal, meant to be attached to a
  GitHub issue by the user.
- GPU backend policy: CUDA 12.4 default for GTX 10xx to RTX 40xx; CUDA 13.5
  only as experimental for RTX 50 (`sm_120`) with driver R620+; Vulkan as
  experimental for AMD Radeon / Intel Arc and as the NVIDIA fallback (also
  preselected on RTX 50 with driver < R620). Only the selected backend is
  downloaded; models are shared. Integrated Intel GPUs are warned about,
  not officially supported.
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
  `APPVER` + exe resource, checks the shipped `version.txt` and LF line
  endings in shipped files.
- `.github/ISSUE_TEMPLATE/bug_report.yml` asks for the exported diagnostics
  file, app version, backend and GPU, and a privacy confirmation (no audio,
  transcripts, tokens or clipboard).
- Overlay/label colors and gesture timings are constants at the top of
  `voice-tray.ahk`.

## Verify

```powershell
npm test            # unit tests (node --test, no deps)
npm run check       # node --check + version drift check (includes lib/log.js)
& "C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe" /ErrorStdOut=UTF-8 /Validate voice-tray.ahk
& "C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe" /ErrorStdOut=UTF-8 /Validate locale.ahk
$tok = (Get-Content "$env:APPDATA\SOBER-STT-8GB\sober-stt.token" -Raw).Trim()
(Invoke-WebRequest http://127.0.0.1:8791/health -Headers @{'X-SOBER-Token'=$tok} -UseBasicParsing).Content
```

For installer changes: rebuild with `pwsh tools/build-installer.ps1`. Test
unattended installs into a temp folder (`/VERYSILENT /SUPPRESSMSGBOXES
/NORESTART /DIR=<temp> /LANG=en /NOICONS /LOG=<log>`) with
`SOBER_STT_BACKEND=cuda124|cuda135|vulkan` in the environment. Use unique
ports and a temp `APPDATA`/`tmpDir` via `config.local.json` when smoke-testing
the installed runner so production state and port 8791 are untouched.
