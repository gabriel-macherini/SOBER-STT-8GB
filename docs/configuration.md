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
| `tmpDir` | empty (`%TEMP%`) | Where the WAV, level, phase, log and last-transcript files live |
| `keepLastJson` | `true` | Keep `%TEMP%\sober-stt.last.json` (`text` and `error`) for debugging. `false` writes nothing |
| `preserveClipboard` | `true` | Restore the clipboard, all formats, about 400 ms after pasting; skipped if something else replaced the clipboard first |

## Overlay and gesture constants

These are not in `config.json`. They live at the top of `voice-tray.ahk`:

| Constant | Default | What |
|---|---|---|
| `TAP_MAX` / `GAP` / `HOLD_MIN` | 400 / 800 / 200 ms | Gesture timing |
| `BARS` / `BARW` / `BARGAP` / `BARH` | 17 / 4 / 5 / 30 | Overlay bar geometry |
| `COL_REC` / `COL_TRA` | green / orange | Phase colors |
| `VOICE_DEBUG` | `false` | Gesture log in `%TEMP%\sober-tray.log` |

## Tray menu

**Keep model loaded**, **Start with Windows**, **Language** (English,
Português, Français, Español, persisted in `%APPDATA%\SOBER-STT-8GB\locale`),
**Open folder**, **Open temp folder**, **Copy last transcript**, **Help**
(shows the app version), **Exit**. All choices survive reboots, and the app
follows the selected UI language.

**Keep model loaded** disables the 60 s idle kill, so `llama-server` stays
warm between dictations. It is persisted in
`%APPDATA%\SOBER-STT-8GB\warm.state` and restored at boot.
