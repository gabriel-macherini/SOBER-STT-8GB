# Changelog — SOBER-STT

## [Unreleased]

### Planned
- Streaming dictation: show the text appearing while you speak instead of pasting it once on release.
- Self-editing stream: later, if feasible, have the stream correct itself as it goes.

## [1.2.2] - 2026-12-26

([compare with 1.2.1](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.2.1...v1.2.2))

### Fixed
- Backend switches no longer extract new DLLs over a running `llama-server.exe`. The installer stops only the `llama-server.exe` under `{app}\bin\llama` at `ssInstall` and again before the backend switch, checks that `bin\llama` was actually removed, and aborts with a localized error instead of continuing with a mixed backend.
- `llama-server.exe` now runs inside a Windows Job Object (`llama-job.exe`, built from `tools/llama-job.cs`) with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`. If the runner crashes, is force-killed, or exits without cleanup, the helper sees its stdin pipe close and terminates the server, so it cannot keep VRAM or the ASR port. The runner falls back to a direct spawn with a warning if the helper is missing.
- A healthy ASR server is no longer adopted without an owned process handle. Before spawning, the runner checks what listens on `asrPort`: an orphan with the same install's `llama-server.exe` path is stopped, and a port owned by another process fails with a clear error instead of killing an unrelated app.
- Installer zip extraction now checks the result, keeps the archive on failure, and only removes `bin\_pending` when every selected item verified.
- `voice-tray.ahk` logs real milliseconds (`GetLocalTime`), decodes `\b`, `\f`, `\/` and `\uXXXX` JSON escapes, and drops a redundant clipboard wait.
- README and installer wording use "ditado" instead of "ditada".

### Changed
- The portable Node bundle drops `npm`, `npx`, `corepack` and `node_modules`; the zero-dependency runner only needs `node.exe`.

## [1.2.1] - 2026-12-25

([compare with 1.2.0](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.2.0...v1.2.1))

### Added
- Installer GPU backend page: detects NVIDIA via `nvidia-smi` (VRAM, driver, compute capability) with a WMI fallback for AMD and Intel, and downloads only the selected backend. CUDA 12.4 stays the default for GTX 10xx to RTX 40xx; RTX 50 (`sm_120`) gets CUDA 13.5 (experimental) preselected when the driver is R620 or newer, and Vulkan (experimental) otherwise. AMD Radeon and Intel Arc get Vulkan (experimental), with integrated Intel GPUs warned about but not officially supported. Rerun the installer to switch backends; models are shared. `SOBER_STT_BACKEND=cuda124|cuda135|vulkan` preselects a backend for unattended installs.
- CUDA 13.5 (experimental) llama.cpp b13679 build with its CUDA 13 runtime DLLs, for RTX 50 Blackwell cards that CUDA 12.4 builds cannot run.
- Vulkan (experimental) llama.cpp b13679 build for AMD Radeon, Intel Arc and NVIDIA fallback.
- Local logs in `%APPDATA%\SOBER-STT-8GB\logs`: always-on info level for the tray (`tray.log`) and runner (`runner.log`), with local date/time, version, Windows build, GPU/driver/VRAM/compute capability, backend, pipeline and API errors, and the tail of `llama-server` output on failure. Rotated at 1 MB with 3 backups. `VOICE_DEBUG=1` adds debug detail. Never logs transcripts, clipboard, audio or tokens.
- Help window buttons **Export diagnostics** and **Open logs folder**, plus **Export diagnostics** in the tray menu. Writes `%APPDATA%\SOBER-STT-8GB\exports\sober-stt-diagnostics-<timestamp>.txt` with OS, version, backend, `hardware.txt`, `/health` and the log tails, copies the path to the clipboard and selects the file in Explorer. Nothing is uploaded; attach the file to a GitHub issue (bug report template added).
- Installer writes `%APPDATA%\SOBER-STT-8GB\hardware.txt` (vendor, name, driver, compute, VRAM, backend) for logs and diagnostics.
- Unit tests for `lib/log.js` (timestamp format, rotation, debug gating, non-throwing fallback).

### Changed
- `npm run check` and CI syntax-check `lib/log.js`; `version.txt` is copied into the portable build and checked for LF endings.
- The runner log moved from `%TEMP%\sober-stt.log` to `%APPDATA%\SOBER-STT-8GB\logs\runner.log`. Existing `%TEMP%\sober-stt.log` files are still included in diagnostics exports if present.
- Docs and READMEs describe backend choices, local logs and the diagnostics export.

### Upgrading from 1.2.0
- Existing installs have no `bin\llama\.backend` marker. The installer recognizes the 1.2.0 CUDA 12.4 files as `cuda124` and skips re-downloading the backend when CUDA 12.4 is selected. Rerun the installer and pick another backend to switch; old backend DLLs are removed before the new ones are extracted.

## [1.2.0] - 2026-12-25

([compare with 1.1.0](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.1.0...v1.2.0))

### Added
- Deterministic English number formatting in `lib/numbers.js`: cardinals become digits (`twenty three` -> `23`, `one hundred and five` -> `105`, `two million five hundred thousand` -> `2,500,000`), spoken `point` becomes `.` (`three point one four` -> `3.14`), and `N percent` / `N per cent` becomes `N%`. Articles `a`/`an` stay words, `one` stays a word in pronouns, idioms and proper names (`one of them`, `no one`, `one by one`, `Xbox One`), and quantities become digits (`one week` -> `1 week`, `a hundred` -> `100`).
- English uses comma thousands; Portuguese keeps dot thousands and its `vírgula`/`ponto` decimals. Both languages run in the same deterministic pass, with no model and no added latency.
- 5 English tests in `test/numbers.test.mjs` (16 formatter tests, 24 total).

### Changed
- `ci.yml` runs `npm test` instead of only `test/units.test.mjs`, so both test files run on every push and PR.
- README, README.pt-BR, AGENTS and docs/machine-setup describe the PT-BR and English formatter.

### Compared with 1.0.6

Two releases ago the app ran three models (Parakeet TDT v3, s1-mini, Qwen3-4B) and an LLM cleanup pass. Since 1.0.7 it runs one Qwen3-ASR-1.7B model, and since 1.1.0 a deterministic formatter handles spelled-out numbers without a model, so it adds no VRAM and no latency.

| | 1.0.6 | 1.2.0 |
|---|---|---|
| Models | 3 (Parakeet + 2 normalizers) | 1 (Qwen3-ASR-1.7B + audio projector) |
| Installer download | ~5.1 GB | ~3.3 GB |
| Installed size | ~6.2 GB | ~3.95 GB |
| VRAM while dictating, Portuguese | ~3.6-3.8 GB peak | ~3.7 GB peak (+3,743 MiB measured) |
| VRAM while dictating, English | ~1.5-1.7 GB peak | ~3.7 GB peak (+3,743 MiB measured) |
| RAM while loaded (working set) | not recorded | ~0.9 GB (llama-server 832 MB + runner 53 MB) |
| VRAM idle | 0 | 0 (60 s after the last dictation) |
| 7-clip PT benchmark, total time | 71.8 s | 13.1 s (5.5x faster) |
| 7-clip PT benchmark, average WER | 21.1% | 18.5% |

- **Lighter on disk.** About 1.8 GB less to download and 2.3 GB less installed, with one model instead of three.
- **Same VRAM for Portuguese, heavier for English.** Portuguese peaked around the same ~3.7 GB before and after. English is the heavier case now: 1.0.6 used the smaller s1-mini normalizer there (~1.5-1.7 GB peak), while 1.2.0 runs the same multilingual Qwen3-ASR for both languages (~3.7 GB peak). Idle VRAM stays at zero either way. Accepted trade-off: Qwen3's local transcription is much better, so the extra English VRAM is worth it.
- **No list formatting for now.** Through 1.0.6 the Qwen3-4B normalizer turned spoken list cues (`list:`, `lista:`) into bullet lists. 1.2.0 pastes the raw Qwen3-ASR transcript plus deterministic number formatting, so it does not build lists. Accepted trade-off: Qwen3 transcribes far better locally, so losing list building for now is worth it.
- **Faster.** On the shared 7-clip Portuguese benchmark the old pipeline took 71.8 s in total (56.1 s transcribing, 15.6 s normalizing) and the current one takes 13.1 s. Short warm dictations finish in about 0.3-0.5 s; the 190 s and 217 s clips finish in about 4.8 s and 6.3 s.
- **Fewer errors.** Average WER on the same 7 clips dropped from 21.1% (Parakeet + Qwen3-4B normalizer) to 18.5% (Qwen3-ASR + deterministic formatter). The technical clip went from 48.7% raw to 30.8% once numbers came out as digits.
- **More capable.** Number formatting covers Portuguese and English, and no LLM rewrites the transcript, so words are no longer dropped or reworded by a cleanup pass.
- **How the numbers were measured.** 7 fixed PT clips, 3 runs, median per clip on the RTX 3070. Old column: Parakeet 0.6B (ONNX) + Qwen3-4B normalizer. Current: Qwen3-ASR-1.7B + deterministic formatter. WER is word error rate, lower is better. The 1.0.6 installer bundled whisper.cpp CUDA for Parakeet, so its short-clip transcription was faster than the benchmark's old column, but it still paid the normalizer stage and its VRAM. 1.0.6 VRAM peaks are estimated from that release's model deltas (Qwen3-4B +2,884 MiB, s1-mini +782 MiB, plus the 669 MB Parakeet model); 1.2.0 figures were measured directly (5,520 MiB in use while loaded vs 1,777 MiB idle baseline, back to baseline after killing the server).

## [1.1.0] - 2026-12-25

([compare with 1.0.7](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.7...v1.1.0))

### Added
- Deterministic Portuguese number formatting in `lib/numbers.js`, applied to the Qwen3-ASR transcript before it is saved and pasted: spelled-out cardinals become digits (`dois mil e vinte e seis` -> `2026`, `trezentos` -> `300`, `vinte e três` -> `23`), `N por cento` becomes `N%`, and spoken decimals become `3,14` (`vírgula`) or `1.7` (`ponto`). No extra model, VRAM or latency.
- Ambiguity guards keep articles as words: `um evento`, `um ponto importante`, `uma mulher`, and `nós dois` stay untouched, while quantities become digits (`um dia antes`, `uma semana`, `um real`, `dia um`, `às duas horas`).
- 11 unit tests for the formatter in `test/numbers.test.mjs`.

### Changed
- `npm test` runs both test files and `npm run check` also syntax-checks `lib/numbers.js`.
- README, README.pt-BR, AGENTS and docs/machine-setup describe the number formatter.

## [1.0.7] - 2026-12-25

([compare with 1.0.6](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.6...v1.0.7))

### Changed
- Replaced the three-model pipeline (Parakeet TDT v3 + s1-mini + Qwen3-4B normalizer) with a single `Qwen3-ASR-1.7B` model served by `llama-server`. New `lib/asr.js` owns spawn, health, idle kill, and `/v1/audio/transcriptions`; the runner pre-warms it on `/start`.
- Transcription is raw. No normalizer prompt, language detection, chunking, or heuristic cleanup: the ASR transcript is pasted as-is. The 7-clip PT comparison showed raw Qwen3-ASR matching the hybrid average (21.0% WER vs 19.9% TAGARELA raw / 21.1% with normalizer) while transcribing about 4x faster and freeing the normalizer's VRAM.
- `config.json` now holds `runnerPort`, `asrPort`, `llamaBin`, `asrModel`, `asrMmproj`, `asrContext`, `tmpDir`, `preserveClipboard`, `keepLastJson`.
- Overlay has two phases: recording (green) and transcribing (orange); the normalizing phase is gone.
- `sober-stt.last.json` is now `{ text, error }` (no `raw` or `prompt`).
- Installer downloads 4 items (~3.3 GB download, ~3.95 GB installed): Qwen3-ASR weights + projector, llama.cpp b13679, CUDA runtime.

### Removed
- `lib/stt.js`, `lib/local-llm-manager.js`, `lib/llm-client.js`, `lib/session.js`, `prompts/`, `docs/vendor-lib.md`, `test/captures/`, and old demo GIFs.
- Tray model switching (`POST /models`), chunk toggle (`POST /chunk`), and the unused `GET /models` endpoint. Tray menu now has warm, autostart, language, folders, copy last, help, exit.
- Installer items for Parakeet, s1-mini, Qwen3-4B, and whisper.cpp.

## [1.0.6] - 2026-12-23

([compare with 1.0.5](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.5...v1.0.6))

### Fixed
- Accented characters arrived double-encoded when the tray app pasted text returned by `/result` (`Ã§` instead of `ç`). The tray's `WinHttpRequest` decoded the JSON response as Latin-1 because the runner sent no charset; JSON responses now use `Content-Type: application/json; charset=utf-8`.

### Changed
- Paste moved from the runner's PowerShell/clip.exe chain into the tray app. `PasteText()` now uses AutoHotkey's native clipboard, saving and restoring all clipboard formats with `ClipboardAll()`, and sends Ctrl+V via `keybd_event`. The runner returns the text in `/result`; the tray app focuses the window captured at `/stop` and pastes it. Removes three process spawns and about 1.4 s per dictation.
- `/stop` no longer takes a `pid` body, and the runner log line drops `pasted=` because pasting belongs to the tray now.
- Bundled llama.cpp updated from `b11429` to `b13679` (CUDA 12.4), adding Qwen3-ASR support. The existing `s1-mini` and `Qwen3-4B` models were verified on the new build.

## [1.0.5] - 2026-10-17

([compare with 1.0.4](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.4...v1.0.5))

### Fixed
- Dictation failed on fresh Windows installs whose default execution policy blocks scripts: the runner started the recorder host with `powershell -File rec-host.ps1`, the host died with `cannot be loaded because running scripts is disabled`, and every gesture ended in the generic "Dictation failed" balloon. The host now spawns with `-ExecutionPolicy Bypass`, which applies to that child process only; machines that already allowed scripts never noticed.

## [1.0.4] - 2026-10-17

([compare with 1.0.3](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.3...v1.0.4))

### Fixed
- Pasting dropped the Ctrl modifier in some sessions: `pasteText` now sends raw `keybd_event` with 60 ms gaps instead of WSH `SendKeys("^v")`, which could deliver a bare `v` and paste nothing.
- The tray treated any non-empty reply as success, so the runner's `403 {"ok":false,"error":"bad-token"}` (per-boot token, file deleted on shutdown, so a missing or stale file is normal after a reboot) looked like a started recording: the overlay flashed, nothing was recorded, nothing was pasted and no error was shown. API calls now check the status code, reload the token and retry once.
- The tray read `sober-stt.token` only once, at startup, and only from the state dir; it now falls back to `%TEMP%\sober-stt.token` (the runner writes both) and re-reads on auth failure. A start that the runner refuses is now reported instead of flashing.
- The tray can relink itself: if `/health` does not answer with a valid token it drops the process holding the API port and starts a fresh runner, instead of staying stuck on a runner it cannot authenticate against.
- The installed app now matches the repository byte for byte. A Windows build machine with `core.autocrlf=true` (the GitHub runner default) checked out CRLF text files, and the installer ships them as they are, so `runner.mjs`, `rec-host.ps1`, `config.json`, `lib/` and `prompts/` differed from the source. `.gitattributes` pins LF for the tree and `npm run check` fails if a shipped file comes out CRLF.
- `SOBER-STT.exe` now stamps its own version resource. Windows file properties used to report the AutoHotkey base version (`2.0.30`) instead of the app version, because nothing overrode Ahk2Exe's default.

### Changed
- `%TEMP%\sober-stt.log` lines are timestamped, and every dictation logs one outcome line (`PIPE seq=… ok=… error=… pasted=… chars=…`), so "balloon flashed, nothing pasted" can be diagnosed from the log.

## [1.0.3] - 2026-10-16

([compare with 1.0.2](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.2...v1.0.3))

### Added
- Demo GIFs in the README: dictating with the live overlay, and the tray menu.
- `README.pt-BR.md`, plus `docs/configuration.md`, `docs/api.md`, `docs/troubleshooting.md` and `docs/building.md`.

### Changed
- README is a first-time-user document: pitch, install, use, how it works, privacy, docs index. It states its focus up front (one gesture, plug and play, zero VRAM when idle, NVIDIA and CUDA only for now). Reference material moved into `docs/`, and the two languages are now two files instead of one.
- Installer GPU warnings now say the bundled binaries are CUDA-only, instead of promising a CPU fallback the app does not implement.
- `docs/machine-setup.md` absorbed the dev-machine table and the measured latencies, and no longer claims the API is auth-free (it needs the per-boot token).

### Fixed
- The release workflow locates Ahk2Exe instead of assuming the Chocolatey package layout, which is what broke the first 1.0.2 release build.
- `tools/check-version.mjs` reads the build example from `docs/building.md`, where it now lives.

## [1.0.2] - 2026-10-16

([compare with 1.0.1](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.1...v1.0.2))

### Added
- Loopback API auth: per-boot token (`X-SOBER-Token`) + Host/Origin checks (web pages can no longer drive the mic).
- Tray: temp-folder / copy-last-transcript menu, error balloon, Esc cancels recording, overlay on the mouse monitor, app version in Help/tooltip.
- `GET /last` endpoint; runner log to `sober-stt.log`; 20 unit tests + CI.
- Installer: SHA-256 verification of downloads, settings cleanup on uninstall.
- Docs: requirements/privacy/troubleshooting/API tables, SECURITY.md, vendoring note.

### Fixed
- PT download list empty, spaces in paths, crash without PowerShell 7, `config.local.json` ignored by tray, model-dir mismatch, recorder queue desync, silent failures.

### Changed
- Last WAV deleted after every dictation (`"keepLastJson": false` disables the transcript file); clipboard restored after paste; focused window restored before pasting.

## [1.0.1] - 2026-10-15

([compare with 1.0.0](https://github.com/gabriel-macherini/SOBER-STT-8GB/compare/v1.0.0...v1.0.1))

### Added
- Trilingual list triggers (`lista`/`dois pontos`, `list`/`colon`, `liste`/`deux-points`, literal `:`) with same-language few-shot bias in PT/EN/FR.
- List-aware chunking for long dictations (>60 words, ~40-word pieces, lists never split), with a tray toggle (on by default).
- Per-slot model switching from the tray (Transcription / EN / PT-FR), validated and persisted per machine.
- Tray Help window with usage, normalization check, and clickable GitHub link.
- Four UI languages (English base, Português, Français, Español) in the installer and the app, persisted across reboots.
- Install-time GPU compatibility check (missing NVIDIA / too-old CUDA families / <6 GB VRAM), each with continue-or-cancel.
- `prompts/stt-system-prompt-v2.md` test prompt + `promptFile` switching in `config.json`.
- `installer/downloads.json` versioned manifest (shown verbatim in the wizard) and per-item download resume.
- `GET /health` now reports dependency files and active models.

### Fixed
- Pinned llama.cpp b11429 removed `--no-mmap` and deprecated template kwargs (servers died on spawn → 30 s stalls): flags are now probed per binary (`--load-mode none` / `--reasoning off` vs legacy), old builds keep working.
- Accent-less French misrouted to the EN-only model; language detection now scores PT/FR function words.
- Accent-less PT tech sentences (`mostra os locks…`, `aperta entre…`) misrouted to EN.
- S1 ignoring an explicit list cue now falls back to Qwen instead of returning prose.
- Ready-page download list rendered as one broken line; destination page showed only ~100 MB instead of ~5.9 GB.

### Changed
- Temp files renamed `opencode-stt.*` → `sober-stt.*` (`sober-stt.wav`, `.level`, `.phase`, `.last.json`); tray log is `sober-tray.log`.
- Brand is SOBER-STT everywhere user-visible (tray tips, Help, README); README is English-first with no Portuguese leftovers in the EN section.

### Removed
- All toast notifications (state stays on the tray icon + overlay; failures land in `sober-stt.last.json`).
- The experimental cross-chunk list renumbering toggle.

## [1.0.0] - 2026-10-14

- First one-click installer: folder choice, Desktop/Start icons, Start-with-Windows task, model + CUDA binary downloads, uninstaller with keep-models option.
- Portable zero-dependency build (compiled tray `.exe`, portable Node, no AutoHotkey needed on target).
- `config.json` machine config, vendored `lib/`, `POST /models` groundwork, autostart tray item.
