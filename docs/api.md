# Local API

The runner listens on loopback only, `127.0.0.1:8791` by default (see
`runnerPort`), and every request needs the per-boot token from
`%APPDATA%\SOBER-STT-8GB\sober-stt.token` (also written to
`<tmpDir>\sober-stt.token`) in the `X-SOBER-Token` header. Host and Origin are
checked as well, so a web page cannot reach your mic. That is enough to build
your own front end: a Stream Deck, a hotkey script, a different overlay.

| Endpoint | What |
|---|---|
| `POST /start` | Start recording and pre-warm Qwen3-ASR |
| `POST /stop` | Stop recording and transcribe. Returns `{seq}` at once. The caller polls `/result` and pastes the returned `text` (the tray app does it in AutoHotkey) |
| `GET /result?seq=N` | Poll the dictation result: `{done, ok, text, error}` |
| `GET /last` | Last dictation (`text`, `error`) |
| `POST /cancel` | Cancel the recording |
| `POST /kill` | Kill `llama-server` and free VRAM |
| `POST /warm {"enabled":bool}` | Keep the model loaded between dictations |
| `GET /health` | `{recording, processing, warm, phase, tmpDir, deps}` |

## Example

```powershell
$tok = (Get-Content "$env:APPDATA\SOBER-STT-8GB\sober-stt.token" -Raw).Trim()
(Invoke-WebRequest http://127.0.0.1:8791/health `
  -Headers @{ 'X-SOBER-Token' = $tok } -UseBasicParsing).Content
```

The `deps` field in that response lists any missing ASR files
(`llamaBin`, `asrModel`, `asrMmproj`), which is the quickest way to see
what the runner found.
