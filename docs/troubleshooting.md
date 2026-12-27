# Troubleshooting

| Symptom | Fix |
|---|---|
| SmartScreen blocks the installer | It is unsigned. More info, then Run anyway |
| Nothing records | Settings > Privacy > Microphone: allow desktop apps. Check the Windows default input |
| Dictation fails or a balloon flashes with an error | Open `%APPDATA%\SOBER-STT-8GB\logs\runner.log`; failed starts include the tail of `llama-server` output with the real error |
| Dictation fails right after install, `%TEMP%\sober-stt.log` (1.2.0 and older) says "running scripts is disabled" | Fixed in 1.0.5. On older builds run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` and restart the app |
| AMD Radeon or Intel Arc GPU | Rerun the installer and pick **Vulkan (experimental)**; only the selected backend is downloaded. Integrated Intel GPUs are not officially supported |
| NVIDIA RTX 50 | CUDA 13.5 (experimental) needs driver R620 or newer; rerun the installer and pick it. With an older driver the installer preselects Vulkan (experimental) |
| CUDA 12.4 build fails on an RTX 50 card | CUDA 12.4 has no kernels for `sm_120`. Rerun the installer and pick CUDA 13.5 (experimental) |
| Backend switch says it could not stop `llama-server` or remove the old backend files | Close SOBER-STT and run the installer again. The installer stops only the `llama-server.exe` inside the install folder and aborts rather than mixing old and new DLLs |
| Port conflict | The runner stops an orphan `llama-server` from the same install; if another process owns `asrPort`, it fails with an explicit error. Change `runnerPort` in `config.json` or `config.local.json` (and `asrPort` if 8080 is taken), then check `/health` |
| Text did not paste | Open `%TEMP%\sober-stt.last.json`: `text` is what was produced, `error` why it failed. The tray menu has Copy last transcript |
| Need to report a bug | Help > **Export diagnostics** (or tray menu), then attach the exported file to a [GitHub issue](https://github.com/gabriel-macherini/SOBER-STT-8GB/issues/new?template=bug_report.yml) |

## Logs

Logs are local only. They never contain audio, transcripts, clipboard contents or tokens.

| What | Where |
|---|---|
| Runner + ASR | `%APPDATA%\SOBER-STT-8GB\logs\runner.log` (rotated at 1 MB, 3 backups: `.1` to `.3`) |
| Tray app | `%APPDATA%\SOBER-STT-8GB\logs\tray.log` (same rotation) |
| Extra detail | Start the app with `VOICE_DEBUG=1` to add debug lines to the same logs |
| Installer snapshot | `%APPDATA%\SOBER-STT-8GB\hardware.txt` (vendor, name, driver, compute capability, VRAM, backend) |
| Last dictation | `<tmpDir>\sober-stt.last.json`, `%TEMP%` by default |
| Legacy runner log | `%TEMP%\sober-stt.log` from 1.2.0 and older; still included in the diagnostics export when present |

Every runner session starts with a header (version, local time, timezone, Node, Windows build, GPU/driver/VRAM/compute, backend, config, dependency check). Info level is always on; `VOICE_DEBUG=1` only adds detail (raw `llama-server` chunks, gesture timing, polling).

## Diagnostics export

1. Open **Help** from the tray menu (or use **Export diagnostics** directly in the tray menu).
2. Click **Export diagnostics**. **Open logs folder** does exactly that if you only want to browse the files.
3. The app writes `%APPDATA%\SOBER-STT-8GB\exports\sober-stt-diagnostics-<yyyyMMdd-HHmmss>.txt`, copies that path to the clipboard and selects the file in Explorer. The Help window shows the path as the status line.
4. Attach that `.txt` to a [bug report](https://github.com/gabriel-macherini/SOBER-STT-8GB/issues/new?template=bug_report.yml). Nothing is uploaded automatically and the app has no telemetry.

The report contains: app version, Windows build, architecture, backend, install folder, state folder, `hardware.txt`, the live `/health` response, and the tails of `runner.log`, `tray.log` and (if present) the legacy `%TEMP%\sober-stt.log`. It is plain UTF-8 text; open it before posting if you want to check its contents.

## Checking the runner

```powershell
$tok = (Get-Content "$env:APPDATA\SOBER-STT-8GB\sober-stt.token" -Raw).Trim()
(Invoke-WebRequest http://127.0.0.1:8791/health `
  -Headers @{ 'X-SOBER-Token' = $tok } -UseBasicParsing).Content
```

Status 403 means the token is wrong or missing, which is usually a stale file
from an earlier boot. Restart the tray app and the runner writes a new one.
The runner writes the token to both `%APPDATA%\SOBER-STT-8GB\sober-stt.token` and
`<tmpDir>\sober-stt.token`.

## Switching GPU backend

Rerun the installer. It keeps models, your settings and the current backend if
you choose the same one; picking a different backend downloads only that
backend's files, stops the installed `llama-server.exe`, removes the old DLLs
from `bin\llama`, verifies the folder is gone, and writes the new marker
`bin\llama\.backend`. If the stop or removal fails it aborts with instructions
instead of extracting over files in use. Unattended installs can preselect a
backend with `SOBER_STT_BACKEND=cuda124`, `cuda135` or `vulkan`.
