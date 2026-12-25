# SOBER-STT-8GB

Local voice dictation for Windows. Small by design: one gesture, one model, nothing to configure, zero VRAM when idle. Tuned for an 8 GB card.

![Windows](https://img.shields.io/badge/Windows-10%2F11-0078D4?logo=windows&logoColor=white)
![Node](https://img.shields.io/badge/Node-22+-339933?logo=node.js&logoColor=white)
![AutoHotkey](https://img.shields.io/badge/AutoHotkey-v2-334455?logo=autohotkey&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Local](https://img.shields.io/badge/100%25%20local-no%20cloud-blue)

[Português](README.pt-BR.md)

Double-tap and hold **CapsLock**, speak, release. Your words are transcribed locally by **Qwen3-ASR-1.7B** and pasted into the window with focus. Warm dictation lands in a fraction of a second to a few seconds depending on length, on an RTX 3070.

## Design

Four constraints shape everything here.

- One gesture. Double-tap and hold CapsLock, nothing to bind, nothing to open before the first dictation. CapsLock keeps its normal job the rest of the time, and the gesture timings are constants at the top of `voice-tray.ahk` if you want to tune them.
- Plug and play. The installer brings the runtime, the model, and the CUDA binaries, asks for no admin rights, and writes every machine path into `config.json` so the folder can move to another PC.
- Zero VRAM when idle. The ASR server loads on demand and dies 60 s after the last dictation, or immediately on Exit. That is what makes an 8 GB card enough. The trade is disk: about 2.5 GB of model weights.
- Few moving parts. One Node runner file with no npm dependencies, one persistent PowerShell recorder host, one ASR module (`lib/asr.js`) driving `llama-server`, and raw transcription pasted as-is, with no second model for cleanup. A tiny deterministic formatter (`lib/numbers.js`) turns spelled-out Portuguese and English numbers into digits, with no model and no added latency.

## Compared with 1.0.6

1.0.6 ran three models (Parakeet TDT v3 + s1-mini + Qwen3-4B normalizer). 1.2.0 runs one Qwen3-ASR-1.7B model plus a deterministic number formatter for Portuguese and English.

| | 1.0.6 | 1.2.0 |
|---|---|---|
| Installer download | ~5.1 GB | ~3.3 GB |
| Installed size | ~6.2 GB | ~3.95 GB |
| VRAM while dictating (PT / EN) | ~3.6-3.8 GB / ~1.5-1.7 GB | ~3.7 GB / ~3.7 GB |
| 7-clip PT benchmark, total | 71.8 s | 13.1 s (5.5x faster) |
| 7-clip PT benchmark, WER | 21.1% | 18.5% |

Portuguese VRAM is roughly unchanged, English is heavier because one multilingual model now serves both, and idle VRAM is still 0. Disk use is about 2.3 GB smaller. Full methodology in the [1.2.0 release notes](https://github.com/gabriel-macherini/SOBER-STT-8GB/releases/tag/v1.2.0).

## Trade-offs and next step

- No list formatting for now. Up to 1.0.6 the Qwen3-4B normalizer turned spoken list cues (`list:`, `lista:`) into bullet lists. The raw Qwen3-ASR path pasted since 1.0.7 does not, and the deterministic formatter only rewrites numbers. Accepted: Qwen3's local transcription is far superior, so losing list building for now is worth it.
- English uses more VRAM, and that is worth it too. 1.0.6 ran a smaller English-only model (~1.5-1.7 GB peak); 1.2.0 runs the multilingual Qwen3-ASR for both languages (~3.7 GB peak). The quality and speed gain of Qwen3 is worth the extra VRAM.
- Next step: streaming. Today the transcript is pasted once when you release the key. The next development turns dictation into a stream so text appears while you speak and, later, if feasible, the stream self-edits and applies corrections as it goes.

NVIDIA only, for now. The ASR server and CUDA binaries ship as CUDA builds, and that is where the 8 GB target comes from. On AMD it is not plug and play: llama.cpp publishes Windows Vulkan builds, so that would need a manual build or a config change.

## Install

Download `SOBER-STT-Setup-*.exe` from [Releases](https://github.com/gabriel-macherini/SOBER-STT-8GB/releases/latest) and run it. The wizard asks for a folder (default `%LocalAppData%\SOBER-STT-8GB`, no admin rights needed) and a UI language, then checks your GPU. It lists exactly what it will download: about 3.3 GB total (Qwen3-ASR weights + projector, llama.cpp, CUDA runtime), skipped when already present. Nothing else is needed on the target machine, no Node, no AutoHotkey, no clone.

| Need | Minimum | Notes |
|---|---|---|
| OS | Windows 10/11 x64 | The recorder and the paste step are Windows-only |
| GPU | NVIDIA, 6+ GB VRAM | Everything the installer ships is CUDA; AMD would need a manual Vulkan build |
| Disk | ~4 GB free | About 3.3 GB downloaded, ~3.95 GB installed |
| Mic | Any default Windows input | Check Settings > Privacy > Microphone if nothing records |
| Shell | PowerShell 7 | Falls back to `powershell.exe` 5.1 on its own |

## Use

1. Double-tap **CapsLock** and hold the second tap. The overlay shows live mic bars.
2. Speak.
3. Release. The transcript is pasted where your cursor is.

The bars carry the phase color: green while recording, orange while transcribing. Esc cancels a recording. The tray menu holds the toggles, language, folder shortcuts, Copy last transcript, and Exit, which frees VRAM on the spot.

## How it works

```
CapsLock (AutoHotkey tray app)
   │  double-tap-and-hold → POST /start
   ▼
rec-host.ps1 ── mic ──► sober-stt.wav (+ live level 0-100)
   │  release → POST /stop (async, returns {seq} at once)
   ▼
llama-server (Qwen3-ASR-1.7B + mmproj) ──► transcript
   │  GET /result?seq=N
   ▼
clipboard + Ctrl+V ──► focused window
```

The tray app and the Node runner talk over loopback only, behind a per-boot token, so a web page cannot reach your mic.

- `/stop` returns at once and the tray polls for the result, so the overlay keeps repainting while the ASR server works.
- Recording pre-warms Qwen3-ASR in the background, hiding most of the cold load behind the time you spend speaking.
- One model does the transcription; the only post-processing is the deterministic number formatter, which rewrites number phrases and leaves everything else verbatim.

## Privacy

Audio never leaves the machine. Transcription runs locally, and the only network access is the installer fetching the model and GPU binaries once, from Hugging Face and GitHub. The WAV is deleted after every dictation. The last transcript stays in `%TEMP%\sober-stt.last.json` unless you set `keepLastJson` to false.

## Docs

| Doc | What is in it |
|---|---|
| [configuration](docs/configuration.md) | `config.json` keys, overlay constants |
| [api](docs/api.md) | Loopback endpoints, the token, a PowerShell example |
| [troubleshooting](docs/troubleshooting.md) | Nothing records or pastes, logs, port conflicts |
| [building](docs/building.md) | Running from source, portable + installer builds, release flow, CI |
| [machine setup](docs/machine-setup.md) | The machine this was tuned on, measured latencies |

## Credits and licenses

MIT for this repo. The installer fetches third-party weights and binaries: Qwen3-ASR-1.7B (see its model card), llama.cpp builds (MIT). Check each upstream for its terms.

## License

MIT, see [LICENSE](LICENSE).
