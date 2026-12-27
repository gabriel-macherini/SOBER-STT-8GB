# Building and releasing

## Running from source

You need Node 22+ and AutoHotkey v2, plus the binaries and models laid out as in
`config.json`. A fresh clone alone will not dictate, because the installer is
what normally brings the binaries:

```powershell
& "C:\Program Files\AutoHotkey\v2\AutoHotkey64.exe" "C:\path\to\SOBER-STT-8GB\voice-tray.ahk"
```

Double-tap and hold CapsLock and it should record. Per-machine paths go in
`config.local.json` (gitignored, never commit it).

## Manual binary layout

Mirrors `installer/downloads.json`: URL to destination under the install
folder.

| File | Destination |
|---|---|
| `https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/main/Qwen3-ASR-1.7B-Q8_0.gguf` | `models/` |
| `https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/main/mmproj-Qwen3-ASR-1.7B-Q8_0.gguf` | `models/` |
| llama.cpp `b13679` `llama-b13679-bin-win-cuda-12.4-x64.zip` (extract, `cuda124`) | `bin/llama/` |
| llama.cpp `b13679` `cudart-llama-bin-win-cuda-12.4-x64.zip` (extract, `cuda124`) | `bin/llama/` |
| llama.cpp `b13679` `llama-b13679-bin-win-cuda-13.5-x64.zip` (extract, `cuda135`, experimental) | `bin/llama/` |
| llama.cpp `b13679` `cudart-llama-bin-win-cuda-13.5-x64.zip` (extract, `cuda135`, experimental) | `bin/llama/` |
| llama.cpp `b13679` `llama-b13679-bin-win-vulkan-x64.zip` (extract, `vulkan`, experimental) | `bin/llama/` |

Models are shared by every backend. Pick one backend: `cuda124` for NVIDIA GTX
10xx to RTX 40xx (default), `cuda135` for RTX 50 (`sm_120`, driver R620+), or
`vulkan` for AMD Radeon, Intel Arc and NVIDIA fallback. The installer records
the selected one in `bin/llama/.backend`; without a marker it recognizes the
1.2.0 CUDA 12.4 file set as `cuda124`. The README has the support caveats.

## Installer backend handling

`installer/downloads.json` tags each item with a backend (or none for shared
models). The wizard downloads only the selected backend, skips shared items
that already exist, and stages backend zips in `bin\_pending` so the old backend
keeps working until the install step. The installer calls `StopInstalledLlama`
at `ssInstall` (every install/upgrade) and again in `ssPostInstall` before a
switch: via WMI it finds only `llama-server.exe` whose `ExecutablePath` is
`{app}\bin\llama\llama-server.exe`, kills it with `taskkill /F /PID`, and
verifies it is gone; it never runs a global `taskkill /IM`. On a switch,
`ssPostInstall` removes `bin\llama`, aborts with the localized `BackendBusy`
message if the folder could not be removed, and only then extracts the staged
zips and writes the marker. On a rerun with the same backend nothing is
downloaded or touched. Zips are extracted with `{sys}\tar.exe` (bsdtar, inbox
since Windows 10 1803), not PowerShell `Expand-Archive`: Windows PowerShell 5.1
can load PowerShell 7's `Microsoft.PowerShell.Archive` module through
`PSModulePath` and fail with "Cannot find an overload for
ExtractToDirectory" while exiting 0.

## Runtime process lifecycle

`tools/build-portable.ps1` compiles `tools/llama-job.cs` with the .NET Framework
`csc.exe` into `llama-job.exe` next to `runner.mjs`. `lib/asr.js` starts
`llama-job.exe <llama-server.exe> ...args` with a stdin pipe. The helper creates
a Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, assigns
`llama-server.exe` to it, relays stdout/stderr, and waits for EOF on stdin. When
the runner exits or is force-killed, the pipe closes, the helper terminates the
job, and the server cannot linger with VRAM or the ASR port. Running from
source without the helper logs a warning and spawns `llama-server.exe` directly.
Before any spawn, the runner inspects listeners on `asrPort`: it stops only
orphans whose executable path matches the configured `llamaBin`, and fails with
an explicit error if another process owns the port. A healthy server is reused
only while the runner still holds its process handle.

GPU detection runs 64-bit `nvidia-smi` via `{sysnative}` and
`ExecAndCaptureOutput` (a plain `cmd.exe` under WOW64 looks in SysWOW64 and
falls back to WMI with an inaccurate driver and no compute capability). WMI is
still the fallback for AMD/Intel and when `nvidia-smi` is missing. The installer
writes `%APPDATA%\SOBER-STT-8GB\hardware.txt` and seeds `locale`; the runner
reads the hardware snapshot for its log header and the diagnostics export.
`SOBER_STT_BACKEND=cuda124|cuda135|vulkan` preselects a backend for unattended
installs.

## Building the installer

Prerequisites: AutoHotkey v2 for Ahk2Exe, and Inno Setup 6.4+ (`ExecAndCaptureOutput` is used for GPU detection; tested with 6.7.3, `winget install JRSoftware.InnoSetup`).

```powershell
pwsh tools/build-portable.ps1   # dist/SOBER-STT: exe + portable Node + app files
pwsh tools/build-installer.ps1  # dist/SOBER-STT-Setup-1.2.2.exe
```

`build-portable.ps1` locates AutoHotkey on its own. Set `AHK_DIR` to a folder
holding `Compiler\Ahk2Exe.exe` and `v2\AutoHotkey64.exe` to override that.

## Line endings

The whole tree is LF (`.gitattributes`: `* text=auto eol=lf`), and the installer
copies `runner.mjs`, `rec-host.ps1`, `config.json` and `lib/`
verbatim. A Windows working tree with CRLF (`core.autocrlf=true`, the GitHub
runner default) therefore ships files that do not match the repository, which is
how 1.0.4 first shipped. `npm run check` fails when a shipped file comes out
CRLF. After changing `.gitattributes`, refresh an existing clone with
`git add --renormalize .` and `git checkout-index -a -f`: git considers a CRLF
working tree clean under the new attribute and will not rewrite it on its own.

## Versions

`version.txt` is the source of truth. `tools/check-version.mjs` fails when the
installer `AppVersion`, the CHANGELOG header, the build example above, the
shipped `version.txt`, or the tray `APPVER` drift from it; the portable build
copies `version.txt` so the runner log session header can print it. The compiled exe takes its Windows version resource
from the `;@Ahk2Exe-Set*` directives at the top of `voice-tray.ahk`; the check
also fails when `SetFileVersion` or `SetProductVersion` drift from `version.txt`.
Without those directives Ahk2Exe stamps the AutoHotkey base version instead
(`2.0.30`, which is what 1.0.4 used to report). Download versions and their
SHA-256 pins live in `installer/downloads.json`, which the wizard lists verbatim;
bump a version there and rebuild.

## Releasing

1. Bump `version.txt`.
2. Add a `CHANGELOG.md` section for the version.
3. Rebuild, commit, then tag and push:

```powershell
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin main
git push origin vX.Y.Z
```

Pushing a `v*` tag runs the `release` workflow: tests, portable build,
installer build, then a published GitHub release whose notes are that
version's CHANGELOG section plus the installer SHA-256. To do it by hand
instead:

```powershell
gh release create vX.Y.Z --notes-file - dist/SOBER-STT-Setup-X.Y.Z.exe
```

## CI

| Workflow | Trigger | What |
|---|---|---|
| `ci` | push to `main`, pull requests | `npm test` (unit tests) and `npm run check` (version drift) |
| `release` | `v*` tags | tests, portable build, installer build, GitHub release |
