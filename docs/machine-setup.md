# Machine setup (performance reference)

Everything outside this repo that affects speed or quality, in one place.
Nothing here is a secret: no API keys or credentials exist anywhere in this
pipeline. Every endpoint is loopback, and the runner asks for a per-boot token
that lives in `%APPDATA%\SOBER-STT-8GB\sober-stt.token` (also written to `<tmpDir>\sober-stt.token`).

## The machine this was tuned on

| Piece | What | Notes |
|---|---|---|
| OS | Windows 11, RTX 3070 8 GB, Ryzen 5 5600 | The VRAM policy is tuned for 8 GB |
| Node | 22, on `PATH` | ESM, zero npm dependencies |
| AutoHotkey | v2 (`AutoHotkey64.exe`) | Runs `voice-tray.ahk` |
| Mic | Fifine Hub as the Windows default input | Native winmm through `rec-host.ps1`, because `sox -d` is broken on Win11 |
| ASR | `bin\llama\llama-server.exe` (`b13679`, CUDA 12.4 default; CUDA 13.5 and Vulkan experimental) with `Qwen3-ASR-1.7B-Q8_0.gguf` (2.16 GB) + `mmproj-Qwen3-ASR-1.7B-Q8_0.gguf` (356 MB) | One server, spawned on demand |
| Pipeline code | `runner.mjs` + `lib/asr.js` + `lib/numbers.js` + `lib/log.js` | No LLM normalizer, no chunking; deterministic PT-BR and English number formatting only; local logs in `%APPDATA%\SOBER-STT-8GB\logs` |

## Audio input

- Windows default input: Fifine Hub (USB). The recorder (`rec-host.ps1`)
  opens winmm at **16 kHz / mono / 16-bit**; if the device runs at 48 kHz,
  Windows resamples transparently (negligible CPU).
- Quality lever that matters most: mic gain + room noise, not software.
  Keep the Fifine as default.

## Qwen3-ASR server (llama.cpp)

Flags set by `lib/asr.js`:

| Flag | Value | Why |
|---|---|---|
| `-m` / `--mmproj` | Qwen3-ASR GGUF + audio projector | Audio encoder + language model in one server |
| `--host` / `--port` | `127.0.0.1` / `asrPort` (8080) | Loopback only |
| `-c` | 8192 | Long dictations need room; 8192 holds several minutes of speech |
| `--temp` | 0 | Deterministic output |
| `-ngl` | 99 | Full GPU offload (8 GB card) |
| `--flash-attn` | on | Faster attention on RTX |
| `--reasoning off` (new) / `--load-mode none` or `--no-mmap` (old) | — | Probed per binary so custom llama.cpp builds keep working |

This repo's policy on top: pre-warm at record start (hidden behind the time
you spend speaking), 60 s idle kill when cold, persisted warm toggle
otherwise.

Experimental backends, same machine and build `b13679`, measured separately:
Vulkan on the RTX 3070 reports `Vulkan0: NVIDIA GeForce RTX 3070 (8017 MiB free)`,
becomes ready in about 5 s, finishes a first real PT clip in about 9.8 s
(prompt eval 9.2 s) and a warm repeat in 236 ms, with output matching CUDA
12.4; CUDA 12.4 takes 432 ms on that clip. The recording pre-warm hides most
of the Vulkan cold first clip. CUDA 13.5 is for RTX 50 (`sm_120`) and needs
driver R620+; it was not benchmarked on this machine.

## Measured latencies (RTX 3070)

Numbers from the machine above; yours will differ. From the 1.0.7 model
comparison on 7 PT/FR audio clips (short clips 2 to 25 s, long clips 190 s
and 217 s):

| Step | Cold | Warm |
|---|---|---|
| ASR start (first request after boot) | ~2.1-2.9 s typical, up to ~8.7-11 s peak | hidden by pre-warm |
| Short dictation (<= 25 s) | ~0.3-0.5 s | ~0.3-0.5 s |
| Long dictation (190 s / 217 s) | ~4.8 s / ~6.3 s | ~4.8 s / ~6.3 s |
| Paste (tray app, AHK native) | ~240 ms | ~240 ms |

## Fresh-machine checklist

1. Windows 10/11, NVIDIA CUDA-capable GPU (GTX 10xx / Quadro P-series or newer, 6+ GB VRAM); AMD Radeon / Intel Arc via Vulkan (experimental); RTX 50 via CUDA 13.5 (experimental, driver R620+).
2. Run the installer (`dist/SOBER-STT-Setup-<version>.exe`, built by `pwsh tools/build-installer.ps1`; latest under [Releases](https://github.com/gabriel-macherini/SOBER-STT-8GB/releases/latest)): models come from `installer/downloads.json`, plus only the backend selected on the GPU page.
3. Only for source runs: Node 22+, AutoHotkey v2, and a `config.local.json`
   with your paths (see `config.json`); never commit it.
4. If something goes wrong, export diagnostics from Help or the tray menu and check `%APPDATA%\SOBER-STT-8GB\logs\{runner,tray}.log` (always on; `VOICE_DEBUG=1` adds debug detail).
