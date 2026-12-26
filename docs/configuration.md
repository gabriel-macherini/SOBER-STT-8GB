# Configuration

Machine paths live in `config.json`, relative to the install folder. Absolute
paths and `%ENV%` references also work. A `config.local.json` next to it
(gitignored) overrides values on dev machines.

| Key | Default | What |
|---|---|---|
| `llamaBin` | `bin/llama/llama-server.exe` | llama.cpp server binary |
| `asrModel` | `models/Qwen3-ASR-1.7B-Q8_0.gguf` | Qwen3-ASR weights |
| `asrMmproj` | `models/mmproj-Qwen3-ASR-1.7B-Q8_0.gguf` | Qwen3-ASR audio projector |
| `asrContext` | `8192` | Context size passed to `llama-server` (`-c`) |
| `runnerPort` / `asrPort` | `8791` / `8080` | Local ports. The tray reads `runnerPort` from `config.json` plus `config.local.json` |
| `tmpDir` | empty (`%TEMP%`) | Where the WAV, level, phase, token and last-transcript files live. Logs live in `%APPDATA%\SOBER-STT-8GB\logs` |
| `keepLastJson` | `true` | Keep `<tmpDir>\sober-stt.last.json` (`text` and `error`) for debugging. `false` writes nothing |
| `preserveClipboard` | `true` | Restore the clipboard, all formats, about 400 ms after pasting; skipped if something else replaced the clipboard first |

## GPU backend

The installer chooses the backend (see [troubleshooting](troubleshooting.md#switching-gpu-backend)):

| Backend | Target | Notes |
|---|---|---|
| `cuda124` | NVIDIA GTX 10xx to RTX 40xx | Default for supported NVIDIA cards |
| `cuda135` | NVIDIA RTX 50 (`sm_120`) | Experimental; driver R620 or newer |
| `vulkan` | AMD Radeon, Intel Arc, NVIDIA fallback | Experimental; integrated Intel GPUs not officially supported |

The selected backend is recorded in `bin/llama/.backend`. Rerun the installer to
switch; `SOBER_STT_BACKEND=cuda124`, `cuda135` or `vulkan` preselects one for an
unattended install.

## Overlay and gesture constants

These are not in `config.json`. They live at the top of `voice-tray.ahk`:

| Constant | Default | What |
|---|---|---|
| `TAP_MAX` / `GAP` / `HOLD_MIN` | 400 / 800 / 200 ms | Gesture timing |
| `BARS` / `BARW` / `BARGAP` / `BARH` | 17 / 4 / 5 / 30 | Overlay bar geometry |
| `COL_REC` / `COL_TRA` | green / orange | Phase colors |
| `VOICE_DEBUG` | off | Adds debug detail to the local logs (gesture timing, raw ASR chunks). Set `VOICE_DEBUG=1` before launching |

## Tray menu

**Keep model loaded**, **Start with Windows**, **Language** (English,
Português, Français, Español, persisted in `%APPDATA%\SOBER-STT-8GB\locale`),
**Open folder**, **Open temp folder**, **Copy last transcript**, **Export
diagnostics**, **Help**, **Exit**. All choices survive reboots, and the app
follows the selected UI language.

**Keep model loaded** disables the 60 s idle kill, so `llama-server` stays
warm between dictations. It is persisted in
`%APPDATA%\SOBER-STT-8GB\warm.state` and restored at boot.

**Help** shows the version, links to the GitHub repo and the bug report form,
and has **Export diagnostics**, **Open logs folder** and **OK**.

## Logs, state and exports

Everything lives under `%APPDATA%\SOBER-STT-8GB`:

| Path | What |
|---|---|
| `logs\runner.log` | Runner + ASR log, always on at info level (rotated at 1 MB, 3 backups) |
| `logs\tray.log` | Tray app log, always on at info level (same rotation) |
| `exports\sober-stt-diagnostics-<yyyyMMdd-HHmmss>.txt` | Written by **Export diagnostics**; copy the path, reveal in Explorer, attach to a GitHub issue |
| `hardware.txt` | GPU/backend snapshot written by the installer; read by the runner's log header and the export |
| `warm.state` | **Keep model loaded** toggle (`1` = on) |
| `locale` | UI language (`en`, `pt`, `fr`, `es`) |
| `sober-stt.token` | Per-boot loopback API token (also written to `<tmpDir>` and removed on clean shutdown) |

Logs never contain audio, transcripts, clipboard contents or tokens; `VOICE_DEBUG=1`
only adds detail. The export contains the OS, version, backend, `hardware.txt`,
`/health` and log tails, and nothing is uploaded automatically.
