# Troubleshooting

| Symptom | Fix |
|---|---|
| SmartScreen blocks the installer | It is unsigned. More info, then Run anyway |
| Nothing records | Settings > Privacy > Microphone: allow desktop apps. Check the Windows default input |
| Dictation fails right after install, `%TEMP%\sober-stt.log` says "running scripts is disabled" | Fixed in 1.0.5. On older builds run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` and restart the app |
| AMD GPU | The bundled binaries are CUDA only. See the design note in [the README](../README.md#design) |
| Port conflict | Change `runnerPort` in `config.json` or `config.local.json` (and `asrPort` if 8080 is taken), then check `/health` |
| Text did not paste | Open `%TEMP%\sober-stt.last.json`: `text` is what was produced, `error` why it failed. The tray menu has Copy last transcript |

## Logs

| What | Where |
|---|---|
| Runner + ASR | `<tmpDir>\sober-stt.log`, `%TEMP%` by default |
| Gestures | `%TEMP%\sober-tray.log`, only with `VOICE_DEBUG` on |
| Last dictation | `%TEMP%\sober-stt.last.json` |

## Checking the runner

```powershell
$tok = (Get-Content $env:TEMP\sober-stt.token -Raw).Trim()
(Invoke-WebRequest http://127.0.0.1:8791/health `
  -Headers @{ 'X-SOBER-Token' = $tok } -UseBasicParsing).Content
```

Status 403 means the token is wrong or missing, which is usually a stale file
from an earlier boot. Restart the tray app and the runner writes a new one.
