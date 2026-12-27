#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent

APPVER := "1.2.2"

; Version resource for the compiled exe. Keep these in step with APPVER: version.txt
; is the source of truth and npm run check fails on drift. Without them Ahk2Exe
; stamps the AutoHotkey base version, so Windows file properties reported 2.0.30.
;@Ahk2Exe-SetProductName SOBER-STT
;@Ahk2Exe-SetDescription SOBER-STT (local dictation)
;@Ahk2Exe-SetFileVersion 1.2.2
;@Ahk2Exe-SetProductVersion 1.2.2
;@Ahk2Exe-SetCopyright (c) 2026 Gabriel Macherini

; ============================================================================
; SOBER-STT - tray app
;
; While this script runs, CapsLock gains a "double-tap and hold" gesture to
; record. CapsLock keeps working normally (~ prefix = key passes through).
;
; Quitting the app = voice off + VRAM/RAM freed (kills Qwen3-ASR).
; The runner (runner.mjs) owns the pipeline; this script starts it on launch.
;
; Overlay: wave bars at the bottom, color per phase
;   recording (green) -> transcribing (orange) -> hides
; ============================================================================

PORT := 8791
; Honor config.json so installs can move off the default port on conflict.
; config.local.json (dev override, gitignored) wins when present.
GetCfgVal(text, key) {
    if (RegExMatch(text, '"' . key . '"\s*:\s*(-?\d+)', &m))
        return Integer(m[1])
    if (RegExMatch(text, '"' . key . '"\s*:\s*"([^"]*)"', &m))
        return m[1]
    return ""
}
try {
    cfgText := FileRead(A_ScriptDir "\config.json")
    v := GetCfgVal(cfgText, "runnerPort")
    if (v != "")
        PORT := v
} catch {
}
try {
    localText := FileRead(A_ScriptDir "\config.local.json")
    v := GetCfgVal(localText, "runnerPort")
    if (v != "")
        PORT := v
} catch {
}
PRESERVE_CLIPBOARD := true
for cfgPath in [A_ScriptDir "\config.json", A_ScriptDir "\config.local.json"] {
    try {
        cfgTxt := FileRead(cfgPath)
        if (RegExMatch(cfgTxt, '"preserveClipboard"\s*:\s*(true|false)', &m))
            PRESERVE_CLIPBOARD := (m[1] = "true")
    } catch {
    }
}
NODE := "node"
if FileExist(A_ScriptDir "\node\node.exe")
    NODE := A_ScriptDir "\node\node.exe"
RUNNER := A_ScriptDir "\runner.mjs"
ICON_IDLE := A_ScriptDir "\voice-idle.ico"
ICON_REC := A_ScriptDir "\voice-rec.ico"
ICON_PROC := A_ScriptDir "\voice-proc.ico"

; Gesture (ms)
TAP_MAX := 400
GAP := 800
HOLD_MIN := 200

; Overlay (wave bars)
BARS := 17
BARW := 4
BARGAP := 5
BARH := 30
COL_REC := "0x3FB950"   ; green
COL_TRA := "0xF5A623"   ; orange

; Persistent local logs for diagnostics (never telemetry, never transcript or
; token): %APPDATA%\SOBER-STT-8GB\logs\tray.log, 1 MB rotation with 3 backups.
STATE_DIR := EnvGet("APPDATA") . "\SOBER-STT-8GB"
LOG_DIR := STATE_DIR . "\logs"
LOGF := LOG_DIR . "\tray.log"
EXPORT_DIR := STATE_DIR . "\exports"
HARDWAREF := STATE_DIR . "\hardware.txt"
LOG_MAX_BYTES := 1048576
LOG_MAX_BACKUPS := 3
; Level/phase live where the runner writes them (tmpDir, %TEMP% by default).
; Refreshed from /health at boot; A_Temp is only the fallback.
LEVELF := A_Temp "\sober-stt.level"
PHASEF := A_Temp "\sober-stt.phase"
RefreshTmpPaths() {
    global LEVELF, PHASEF
    try {
        h := HttpGet("/health")
        if (RegExMatch(h, '"tmpDir"\s*:\s*"((?:[^"\\]|\\.)*)"', &m)) {
            dir := StrReplace(m[1], "\\", "\")
            if (dir != "") {
                LEVELF := dir "\sober-stt.level"
                PHASEF := dir "\sober-stt.phase"
            }
        }
    } catch {
    }
}
; Persisted toggles live outside the install folder (which may be read-only).
WARMF := STATE_DIR "\warm.state"   ; "1" = keep model loaded
REG_RUN := "HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Run"
REG_NAME := "SOBER-STT"

#Include locale.ahk
LOCALEF := STATE_DIR "\locale"
global SOBER_TOKEN := ""
TOKENF := STATE_DIR "\sober-stt.token" ; per-boot API token written by runner.mjs
; The runner writes the per-boot token to the state dir AND tmpDir, and deletes
; both on shutdown, so a missing, stale or wrong file is normal. Both paths are
; candidates; keep the first one the API actually accepts. Probes with TryHttp
; on purpose: HttpSend would call back into LoadToken on 403.
LoadToken() {
    global SOBER_TOKEN, TOKENF
    for f in [TOKENF, A_Temp "\sober-stt.token"] {
        try {
            t := Trim(FileRead(f))
            if (t = "")
                continue
            SOBER_TOKEN := t
            if (InStr(TryHttp("GET", "/health", 1500, ""), '"ok":true')) {
                ; Candidate from tmpDir: repair the state-dir copy, which is
                ; where the next boot reads it from.
                if (f != TOKENF) {
                    try FileDelete(TOKENF)
                    try FileAppend(t, TOKENF, "UTF-8")
                }
                return
            }
        } catch {
        }
    }
}
global ActiveLang := "en"

; UI language lookup with English fallback.
T(key) {
    global LANG, ActiveLang
    try {
        if (LANG[ActiveLang].Has(key))
            return LANG[ActiveLang][key]
        return LANG["en"][key]
    } catch {
        return key
    }
}

; Language switch from the tray menu; persists like the other toggles.
SetLanguage(code, *) {
    global ActiveLang, STATE_DIR, LOCALEF
    ActiveLang := code
    try {
        if (!DirExist(STATE_DIR))
            DirCreate(STATE_DIR)
        try FileDelete(LOCALEF)
        FileAppend(code, LOCALEF)
    } catch {
    }
    LogInfo("CFG", "language=" . code)
    BuildTrayMenu()
}

global runnerPID := 0
global warm := false
global lastTapUp := 0
global armed := false
global downTime := 0
global keyDown := false
global OVL := ""
global OVL_TEXT := ""
global OVL_BARSS := []
global OVL_COLOR := ""
global OVL_TICK := 0
global POLL_SEQ := 0
global POLL_N := 0
global POLL_HWND := 0
global CLIP_SAVED := ""
global CLIP_TEXT := ""
; Extra gesture/transport debug lines in tray.log. Off by default; info-level
; app events are always written.
global VOICE_DEBUG := false

LogStamp() {
    st := Buffer(16, 0)
    DllCall("GetLocalTime", "Ptr", st.Ptr)
    return Format("{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03}",
        NumGet(st, 0, "UShort"), NumGet(st, 2, "UShort"), NumGet(st, 6, "UShort"),
        NumGet(st, 8, "UShort"), NumGet(st, 10, "UShort"), NumGet(st, 12, "UShort"),
        NumGet(st, 14, "UShort"))
}

RotateLogFile(file) {
    global LOG_MAX_BACKUPS
    Loop LOG_MAX_BACKUPS - 1 {
        idx := LOG_MAX_BACKUPS - A_Index
        old := file "." idx
        if FileExist(old)
            try FileMove(old, file "." (idx + 1), true)
    }
    if FileExist(file)
        try FileMove(file, file ".1", true)
}

LogLine(level, scope, msg) {
    global LOG_DIR, LOGF, LOG_MAX_BYTES
    try {
        if !DirExist(LOG_DIR)
            DirCreate(LOG_DIR)
        if FileExist(LOGF) && (FileGetSize(LOGF) >= LOG_MAX_BYTES)
            RotateLogFile(LOGF)
        FileAppend(Format("{1} [{2}] {3}: {4}`n", LogStamp(), level, scope, msg), LOGF, "UTF-8-RAW")
    } catch {
    }
}

LogInfo(scope, msg) {
    LogLine("info", scope, msg)
}
LogWarn(scope, msg) {
    LogLine("warn", scope, msg)
}
LogError(scope, msg) {
    LogLine("error", scope, msg)
}
LogDebug(scope, msg) {
    LogLine("debug", scope, msg)
}

Dbg(m) {
    global VOICE_DEBUG
    if (!VOICE_DEBUG)
        return
    LogLine("debug", "GESTURE", m)
}

OsDescription() {
    product := "", disp := "", build := "", ubr := ""
    try product := RegRead("HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "ProductName")
    try disp := RegRead("HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "DisplayVersion")
    try build := RegRead("HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "CurrentBuild")
    try ubr := RegRead("HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "UBR")
    s := product
    if (disp != "")
        s .= " " . disp
    if (build != "") {
        s .= " (build " . build
        if (ubr != "")
            s .= "." . ubr
        s .= ")"
    }
    if (s = "")
        s := A_OSVersion
    return s
}

ReadBackendMarker() {
    try {
        f := A_ScriptDir . "\bin\llama\.backend"
        if FileExist(f)
            return Trim(FileRead(f, "UTF-8"))
    } catch {
    }
    return "unknown"
}

LogBootHeader() {
    global APPVER, LOG_DIR
    LogInfo("APP", "===== SOBER-STT " . APPVER . " tray starting =====")
    LogInfo("APP", "os=" . OsDescription() . " | ahk=" . A_AhkVersion . " | backend=" . ReadBackendMarker() . " | logs=" . LOG_DIR)
}

; ---- Tray state ----------------------------------------------------------
SetState(state) {
    switch state {
        case "rec":
            TraySetIcon(ICON_REC)
            A_IconTip := T("tip.rec")
            ShowOverlay()
        case "proc":
            TraySetIcon(ICON_PROC)
            A_IconTip := T("tip.proc")
            ShowOverlay()
        default:
            TraySetIcon(ICON_IDLE)
            A_IconTip := T("tip.ready") . " v" . APPVER
            HideOverlay()
    }
}

; ---- Overlay (wave bars) ---------------------------------------------------
; Parent click-through/no-activate; each bar is a colored child window.
BuildOverlay() {
    global OVL, OVL_TEXT, OVL_BARSS, BARS, BARW, BARGAP, COL_REC
    OVL := Gui("+AlwaysOnTop -Caption +ToolWindow +E0x08000000 +E0x20")
    OVL.BackColor := "0x0A0A0A"
    OVL.SetFont("s9 cWhite", "Segoe UI")
    contentW := BARS * (BARW + BARGAP) - BARGAP
    OVL_TEXT := OVL.Add("Text", "x12 y8 w" contentW " h16 Center", "Gravando")
    OVL_BARSS := []
    Loop BARS {
        b := Gui("-Caption +ToolWindow +E0x08000000 +E0x20 +Parent" OVL.Hwnd)
        b.BackColor := COL_REC
        b.Show("x0 y0 w" BARW " h" BARW " NoActivate")
        ApplyPill(b, BARW, BARW)
        OVL_BARSS.Push(b)
    }
}

; Rounded corners (pill) for a bar.
ApplyPill(g, w, h) {
    r := DllCall("gdi32\CreateRoundRectRgn", "int", 0, "int", 0, "int", w + 1, "int", h + 1, "int", w, "int", w, "ptr")
    DllCall("user32\SetWindowRgn", "ptr", g.Hwnd, "ptr", r, "int", true)
}

; Rounded corners for the overlay container.
ApplyRound(g, w, h, radius) {
    r := DllCall("gdi32\CreateRoundRectRgn", "int", 0, "int", 0, "int", w + 1, "int", h + 1, "int", radius, "int", radius, "ptr")
    DllCall("user32\SetWindowRgn", "ptr", g.Hwnd, "ptr", r, "int", true)
}

ShowOverlay() {
    global OVL, OVL_BARSS, OVL_COLOR
    if (!OVL)
        BuildOverlay()
    ; Center on the monitor with the mouse, not the primary one.
    CoordMode "Mouse", "Screen"
    MouseGetPos &mx, &my
    mon := 1
    Loop MonitorGetCount() {
        MonitorGet(A_Index, &ml, &mt, &mr, &mb)
        if (mx >= ml && mx < mr && my >= mt && my < mb) {
            mon := A_Index
            break
        }
    }
    MonitorGet(mon, &ml, &mt, &mr, &mb)
    x := ml + ((mr - ml) - 172) // 2
    y := mb - 150
    OVL.Show("x" x " y" y " w172 h68 NoActivate")
    ApplyRound(OVL, 172, 68, 20)
    for b in OVL_BARSS
        b.Show("NoActivate")
    OVL_COLOR := ""
    SetTimer(UpdateOverlay, 60)
}

HideOverlay() {
    global OVL, OVL_BARSS
    SetTimer(UpdateOverlay, 0)
    if (OVL)
        OVL.Hide()
    for b in OVL_BARSS
        b.Hide()
}

UpdateOverlay(*) {
    global OVL, OVL_TEXT, OVL_BARSS, OVL_COLOR, OVL_TICK
    global BARS, BARW, BARGAP, BARH, COL_REC, COL_TRA, PHASEF, LEVELF
    phase := "recording"
    try {
        if FileExist(PHASEF)
            phase := Trim(FileRead(PHASEF))
    } catch {
    }
    if (phase = "idle") {
        HideOverlay()
        return
    }

    col := COL_REC, label := T("ov.rec")
    if (phase = "transcribing") {
        col := COL_TRA, label := T("ov.tra")
    }
    OVL_TEXT.Text := label
    if (col != OVL_COLOR) {
        for b in OVL_BARSS
            b.BackColor := col
        OVL_COLOR := col
    }

    if (phase = "recording") {
        lvl := 0
        try {
            if FileExist(LEVELF)
                lvl := Integer(Trim(FileRead(LEVELF)))
        } catch {
        }
    } else {
        ; no audio: pulse around a mid level, no scrolling
        OVL_TICK += 1
        lvl := 45 + 35 * Abs(Sin(OVL_TICK * 0.18))
    }

    bottom := 8 + 16 + 6 + BARH
    Loop BARS {
        i := A_Index
        env := Sin(3.141592653589793 * i / (BARS + 1))     ; tall in the center, short at the edges
        h := Round(BARW + env * (BARH - BARW) * (0.22 + 0.78 * lvl / 100))
        if (h < BARW)
            h := BARW
        px := 12 + (i - 1) * (BARW + BARGAP)
        b := OVL_BARSS[i]
        b.Move(px, bottom - h, BARW, h)
        ApplyPill(b, BARW, h)
    }
}

; ---- HTTP ------------------------------------------------------------------
; Every call carries the per-boot token. A 403 means "wrong token", never
; success: the runner deletes the token file on shutdown and writes a new one on
; start, so a stale or missing file is normal and must not be read as "the
; runner is up". On 403 we reload the token and retry once; if the API still
; refuses we return "" so callers can react instead of painting an overlay for a
; recording that never started.
HttpPost(path, timeoutMs := 5000, body := "") {
    return HttpSend("POST", path, timeoutMs, body)
}
HttpGet(path, timeoutMs := 1500) {
    return HttpSend("GET", path, timeoutMs, "")
}
HttpSend(method, path, timeoutMs, body) {
    global LastHttpStatus
    r := TryHttp(method, path, timeoutMs, body)
    if (r = "" && LastHttpStatus = 403) {
        LogWarn("HTTP", method . " " . path . " -> 403, reloading token")
        LoadToken()
        r := TryHttp(method, path, timeoutMs, body)
        if (r = "" && LastHttpStatus = 403) {
            LogError("HTTP", method . " " . path . " -> 403 after token reload")
            try TrayTip(T("msg.engine"), "SOBER-STT", "Icon!")
        } else if (r = "") {
            LogWarn("HTTP", method . " " . path . " failed after token reload status=" . LastHttpStatus)
        }
    } else if (r = "" && LastHttpStatus > 0 && LastHttpStatus != 200) {
        ; 0 means the runner is not listening yet; callers log that themselves.
        LogWarn("HTTP", method . " " . path . " -> HTTP " . LastHttpStatus)
    }
    return r
}
TryHttp(method, path, timeoutMs, body) {
    global SOBER_TOKEN, LastHttpStatus
    LastHttpStatus := 0
    try {
        req := ComObject("WinHttp.WinHttpRequest.5.1")
        req.SetTimeouts(2000, 2000, 60000, timeoutMs)
        req.Open(method, "http://127.0.0.1:" . PORT . path, false)
        if (SOBER_TOKEN != "")
            req.SetRequestHeader("X-SOBER-Token", SOBER_TOKEN)
        if (body != "")
            req.SetRequestHeader("Content-Type", "application/json")
        if (body = "")
            req.Send()
        else
            req.Send(body)
        LastHttpStatus := req.Status
        if (req.Status != 200)
            return ""
        return req.ResponseText
    } catch {
        return ""
    }
}

DoStart() {
    Dbg("DoStart")
    LogInfo("REC", "start requested")
    r := HttpPost("/start")
    if (!InStr(r, '"ok":true')) {
        if (r = "") {
            ; No answer at all: the API is down or our token is stale (the token
            ; rotates every boot). Relink once and retry.
            EnsureRunner()
            r := HttpPost("/start")
        }
        if (!InStr(r, '"ok":true')) {
            ; The runner answered with a reason (no microphone, bad token, busy).
            ; Say it instead of flashing an overlay for a start that never was.
            SetState("idle")
            reason := (r = "") ? "no answer (status " . LastHttpStatus . ")" : r
            LogWarn("REC", "start failed: " . reason)
            try TrayTip(InStr(r, "no-mic") ? T("msg.nomic") : T("msg.fail"), "SOBER-STT", "Icon!")
            return
        }
    }
    SetState("rec")
}
DoCancel() {
    Dbg("DoCancel")
    LogInfo("REC", "cancel requested")
    HttpPost("/cancel")
    SetState("idle")
}
DoPipeline() {
    ; /stop returns at once ({started, seq}); the overlay keeps
    ; repainting while phases change, and PollResult closes at the end.
    ; Capture the focused window now: the user may switch away mid-pipeline,
    ; and the tray app itself pastes the returned text (no PowerShell spawn).
    global POLL_SEQ, POLL_N, POLL_HWND, POLL_EMPTY
    Dbg("DoPipeline")
    try {
        POLL_HWND := WinGetID("A")
    } catch {
        POLL_HWND := 0
    }
    LogInfo("PIPE", "stop requested")
    resp := HttpPost("/stop", 10000)
    m := ""
    if (RegExMatch(resp, '"seq"\s*:\s*(\d+)', &m)) {
        POLL_SEQ := Integer(m[1])
        POLL_N := 0
        POLL_EMPTY := 0
        LogDebug("PIPE", "seq=" . POLL_SEQ . " polling")
        SetTimer(PollResult, 150)
    } else {
        ; No seq: the runner never got the clip (token refused / not listening).
        LogWarn("PIPE", "stop failed: " . ((resp = "") ? "no answer (status " . LastHttpStatus . ")" : resp))
        SetState("idle")
    }
}

PollResult(*) {
    global POLL_SEQ, POLL_N, POLL_EMPTY, POLL_HWND
    POLL_N += 1
    r := HttpGet("/result?seq=" . POLL_SEQ, 3000)
    if (r = "") {
        ; No answer at all (runner died mid-pipeline): don't poll for 3 min.
        POLL_EMPTY += 1
        if (POLL_EMPTY >= 8) {
            SetTimer(PollResult, 0)
            SetState("idle")
            LogError("PIPE", "seq=" . POLL_SEQ . " lost runner while polling (status " . LastHttpStatus . ")")
            try TrayTip(T("msg.fail"), "SOBER-STT", "Icon!")
            return
        }
    } else {
        POLL_EMPTY := 0
    }
    if (InStr(r, '"done":true')) {
        SetTimer(PollResult, 0)
        if (InStr(r, '"ok":false')) {
            SetState("idle")
            err := ""
            if (RegExMatch(r, '"error"\s*:\s*"((?:[^"\\]|\\.)*)"', &em))
                err := JsonUnescape(em[1])
            LogWarn("PIPE", "seq=" . POLL_SEQ . " failed error=" . (err != "" ? err : "unknown"))
            ; Failures are silent except one balloon; success stays quiet.
            try TrayTip(T("msg.fail"), "SOBER-STT", "Icon!")
            return
        }
        text := ""
        if (RegExMatch(r, '"text"\s*:\s*"((?:[^"\\]|\\.)*)"', &m))
            text := JsonUnescape(m[1])
        SetState("idle")
        if (text != "") {
            pasted := PasteText(text, POLL_HWND)
            LogInfo("PIPE", "seq=" . POLL_SEQ . " ok chars=" . StrLen(text) . " pasted=" . pasted)
        } else {
            LogWarn("PIPE", "seq=" . POLL_SEQ . " ok but empty text")
        }
        return
    }
    if (POLL_N > 1200) {
        ; A long dictation can outlast 3 min of polling. Don't go idle while
        ; the runner is still processing; extend the wait.
        h := HttpGet("/health", 3000)
        if (InStr(h, '"processing":true')) {
            POLL_N := 1000
            return
        }
        SetTimer(PollResult, 0)
        SetState("idle")
        LogWarn("PIPE", "seq=" . POLL_SEQ . " polling timed out")
    }
}

; JSON string body -> plain text. Covers the escapes JSON.stringify emits
; (backslash, quote, \b, \f, newline, CR, tab, \uXXXX) plus \/.
JsonUnescape(s) {
    s := StrReplace(s, "\\", "\x00")
    s := StrReplace(s, '\"', '"')
    s := StrReplace(s, "\/", "/")
    s := StrReplace(s, "\b", Chr(8))
    s := StrReplace(s, "\f", Chr(12))
    s := StrReplace(s, "\n", "`n")
    s := StrReplace(s, "\r", "`r")
    s := StrReplace(s, "\t", "`t")
    while RegExMatch(s, '\\u([0-9A-Fa-f]{4})', &m)
        s := StrReplace(s, m[0], Chr(Integer("0x" . m[1])))
    return StrReplace(s, "\x00", "\")
}

; Put the window that was focused at /stop back on top before Ctrl+V.
RestoreTarget(hwnd) {
    if (!hwnd)
        return
    try {
        if (WinExist("ahk_id " hwnd)) {
            WinActivate("ahk_id " hwnd)
            WinWaitActive("ahk_id " hwnd, , 0.4)
        }
    } catch {
    }
}

; Ctrl+V via keybd_event: WSH SendKeys once dropped Ctrl on some sessions.
SendCtrlV() {
    DllCall("user32\keybd_event", "UChar", 0x11, "UChar", 0, "UInt", 0, "UPtr", 0)
    DllCall("user32\keybd_event", "UChar", 0x56, "UChar", 0, "UInt", 0, "UPtr", 0)
    Sleep 25
    DllCall("user32\keybd_event", "UChar", 0x56, "UChar", 0, "UInt", 2, "UPtr", 0)
    Sleep 25
    DllCall("user32\keybd_event", "UChar", 0x11, "UChar", 0, "UInt", 2, "UPtr", 0)
}

RestoreClipboard(*) {
    global CLIP_SAVED, CLIP_TEXT
    if !IsObject(CLIP_SAVED)
        return
    saved := CLIP_SAVED
    sent := CLIP_TEXT
    CLIP_SAVED := ""
    CLIP_TEXT := ""
    try {
        ; Don't clobber something the user copied during the 400 ms window.
        if (A_Clipboard = sent)
            A_Clipboard := saved
    } catch {
    }
}

; Paste text into hwnd using AHK's native clipboard (all formats restored).
PasteText(text, hwnd) {
    global PRESERVE_CLIPBOARD, CLIP_SAVED, CLIP_TEXT
    saved := ""
    if (PRESERVE_CLIPBOARD) {
        try saved := ClipboardAll()
    }
    try {
        A_Clipboard := text
    } catch as e {
        LogError("PASTE", "clipboard failed: " . e.Message)
        return false
    }
    RestoreTarget(hwnd)
    SendCtrlV()
    if (IsObject(saved)) {
        CLIP_SAVED := saved
        CLIP_TEXT := text
        SetTimer(RestoreClipboard, -400)
    }
    return true
}

; ---- Lifecycle -------------------------------------------------------------
StartRunner() {
    global runnerPID, NODE, RUNNER
    LoadToken()
    if (InStr(HttpGet("/health"), '"ok":true')) {
        runnerPID := 0
        return true
    }
    LogInfo("APP", "starting runner: " . NODE . " " . RUNNER)
    try Run('"' . NODE . '" "' . RUNNER . '"', A_ScriptDir, "Hide", &runnerPID)
    catch as e {
        LogError("APP", "runner launch failed: " . e.Message)
        return false
    }
    Loop 40 {
        Sleep 200
        LoadToken()
        if (InStr(HttpGet("/health"), '"ok":true')) {
            LogInfo("APP", "runner ready pid=" . runnerPID)
            return true
        }
    }
    LogError("APP", "runner did not answer /health within 8s (pid " . runnerPID . ")")
    return false
}

; Guarantees a runner we can authenticate against. The token rotates every boot
; and is deleted on shutdown, so when the tray starts with a missing or stale
; file it must not adopt a runner it cannot talk to: re-read the token, and if
; that still fails, drop whatever holds the port and start a runner we own.
EnsureRunner() {
    if (InStr(HttpGet("/health"), '"ok":true')) {
        LogInfo("APP", "runner already answering on port " . PORT)
        return true
    }
    LoadToken()
    if (InStr(HttpGet("/health"), '"ok":true')) {
        LogInfo("APP", "runner already answering on port " . PORT . " (token reloaded)")
        return true
    }
    LogInfo("APP", "no healthy runner; starting one")
    KillRunnerOnPort()
    StartRunner()
    ok := InStr(HttpGet("/health"), '"ok":true') != ""
    if (!ok)
        LogError("APP", "runner still not answering /health after restart")
    return ok
}

; Last resort: close the process listening on the API port (an orphan runner
; whose token we cannot read), so a fresh one binds with a token we know.
; netstat goes through a temp file: RunWait's captured output is unreliable here.
KillRunnerOnPort() {
    tmp := A_Temp . "\sober-stt.netstat"
    try {
        FileDelete(tmp)
        RunWait(A_ComSpec . ' /c netstat -ano | findstr LISTENING > "' . tmp . '"', , "Hide")
        for line in StrSplit(FileRead(tmp, "UTF-8"), "`n", "`r") {
            ; <proto> <local:port> <foreign> <state> <pid>, space padded
            if (RegExMatch(line, "^\s*TCP\s+\S*:" . PORT . "\s+\S+\s+LISTENING\s+(\d+)\s*$", &m)) {
                procId := Integer(m[1])
                LogWarn("APP", "closing process on port " . PORT . ": pid=" . procId)
                try ProcessClose(procId)
            }
        }
    } catch {
    }
    try FileDelete(tmp)
}

StopRunner() {
    global runnerPID
    try HttpPost("/kill")
    if (runnerPID) {
        LogInfo("APP", "closing runner pid=" . runnerPID)
        try ProcessClose(runnerPID)
        runnerPID := 0
    }
}

ExitVoice(*) {
    LogInfo("APP", "exit requested")
    HideOverlay()
    StopRunner()
    ExitApp()
}

ToggleWarm(*) {
    global warm, STATE_DIR, WARMF
    warm := !warm
    try {
        if (!DirExist(STATE_DIR))
            DirCreate(STATE_DIR)
        try FileDelete(WARMF)
        FileAppend(warm ? "1" : "0", WARMF)
    } catch {
    }
    LogInfo("CFG", "keep model loaded=" . (warm ? "true" : "false"))
    HttpPost("/warm", 5000, warm ? '{"enabled":true}' : '{"enabled":false}')
    if (warm) {
        A_TrayMenu.Check(T("menu.warm"))
    } else {
        A_TrayMenu.Uncheck(T("menu.warm"))
    }
}

; ---- Autostart (Iniciar com o Windows) ------------------------------------
; Persisted in HKCU\...\Run; A_ScriptFullPath covers both dev (.ahk) and the
; compiled SOBER-STT.exe from the installer.
IsAutostart() {
    global REG_RUN, REG_NAME
    try {
        RegRead(REG_RUN, REG_NAME)
        return true
    } catch {
        return false
    }
}

SetAutostart(enable) {
    global REG_RUN, REG_NAME
    if (enable) {
        try RegWrite('"' . A_ScriptFullPath . '"', "REG_SZ", REG_RUN, REG_NAME)
    } else {
        try RegDelete(REG_RUN, REG_NAME)
    }
}

ToggleAutostart(*) {
    enable := !IsAutostart()
    SetAutostart(enable)
    LogInfo("CFG", "start with Windows=" . (enable ? "true" : "false"))
    if (enable) {
        A_TrayMenu.Check(T("menu.autostart"))
    } else {
        A_TrayMenu.Uncheck(T("menu.autostart"))
    }
}

; ---- Help ---------------------------------------------------------------
; Small window (not MsgBox) so the GitHub URL is a real clickable link and
; the diagnostics export has a button with room for the result text.
global HelpGui := ""
global HelpStatusCtrl := ""
ShowHelp(*) {
    global HelpGui, HelpStatusCtrl
    try HelpGui.Destroy()
    catch {
    }
    HelpGui := Gui("+AlwaysOnTop +ToolWindow", T("help.title") . " v" . APPVER)
    HelpGui.SetFont("s9", "Segoe UI")
    HelpGui.Add("Text", "w420", T("help.body"))
    HelpGui.Add("Link", "w420", '<a href="https://github.com/gabriel-macherini/SOBER-STT-8GB">GitHub: gabriel-macherini/SOBER-STT-8GB</a>')
    HelpGui.Add("Link", "w420", '<a href="https://github.com/gabriel-macherini/SOBER-STT-8GB/issues/new?template=bug_report.yml">' . T("help.issues") . '</a>')
    HelpStatusCtrl := HelpGui.Add("Text", "w420 cGray", "")
    HelpGui.Add("Button", "w140", T("help.export")).OnEvent("Click", HelpExport)
    HelpGui.Add("Button", "w140 x+8 yp", T("help.openlogs")).OnEvent("Click", OpenLogsDir)
    HelpGui.Add("Button", "Default w80 x+8 yp", "OK").OnEvent("Click", (*) => HelpGui.Destroy())
    HelpGui.Show()
}

; Status line under the Help buttons (export path or failure reason).
SetHelpStatus(msg) {
    global HelpStatusCtrl
    try {
        if IsObject(HelpStatusCtrl)
            HelpStatusCtrl.Value := msg
    } catch {
    }
}

HelpExport(*) {
    path := ExportDiagnostics()
    if (path != "") {
        SetHelpStatus(Format(T("help.exported"), path))
    } else {
        SetHelpStatus(T("help.exportfail"))
    }
}

TrayExport(*) {
    path := ExportDiagnostics()
    if (path != "") {
        SetHelpStatus(Format(T("help.exported"), path))
        try TrayTip(Format(T("help.exported"), path), "SOBER-STT")
    } else {
        SetHelpStatus(T("help.exportfail"))
        try TrayTip(T("help.exportfail"), "SOBER-STT", "Icon!")
    }
}

; ---- Support -------------------------------------------------------------
OpenLogsDir(*) {
    global LOG_DIR
    try {
        if !DirExist(LOG_DIR)
            DirCreate(LOG_DIR)
        Run(LOG_DIR)
    } catch as e {
        LogError("APP", "open logs folder failed: " . e.Message)
    }
}

; Last maxBytes of a UTF-8 text file, trimmed to a whole first line.
ReadTailText(path, maxBytes := 262144) {
    try {
        if !FileExist(path)
            return ""
        size := FileGetSize(path)
        if (size <= 0)
            return ""
        f := FileOpen(path, "r", "UTF-8-RAW")
        if !IsObject(f)
            return ""
        try {
            if (size > maxBytes)
                f.Pos := size - maxBytes
            text := f.Read()
        } finally {
            f.Close()
        }
        if (size > maxBytes) {
            i := InStr(text, "`n")
            if (i > 0)
                text := SubStr(text, i + 1)
        }
        return text
    } catch {
        return ""
    }
}

; Single text report for GitHub issues: versions, hardware snapshot, live
; /health and log tails. Never includes audio, transcripts, clipboard or token.
BuildDiagnosticsReport() {
    global APPVER, LOG_DIR, HARDWAREF, STATE_DIR, LastHttpStatus
    nl := "`r`n"
    r := "SOBER-STT diagnostics" . nl
    r .= "generated: " . FormatTime(, "yyyy-MM-dd HH:mm:ss") . nl
    r .= "version: " . APPVER . nl
    r .= "os: " . OsDescription() . nl
    r .= "arch: " . (A_PtrSize = 8 ? "x64" : "x86") . " | ahk: " . A_AhkVersion . nl
    r .= "backend: " . ReadBackendMarker() . nl
    r .= "install: " . A_ScriptDir . nl
    r .= "state: " . STATE_DIR . nl
    r .= "note: logs and hardware details only; no audio, transcript or token." . nl
    r .= nl . "== hardware.txt ==" . nl
    hw := ReadTailText(HARDWAREF, 16384)
    if (Trim(hw) != "")
        r .= RTrim(hw, "`r`n") . nl
    else
        r .= "(missing: run the 1.2.1 installer again to write it)" . nl
    r .= nl . "== health ==" . nl
    h := ""
    try h := HttpGet("/health", 3000)
    if (h != "")
        r .= h . nl
    else
        r .= "(runner not answering; status " . LastHttpStatus . ")" . nl
    for name in ["runner.log", "tray.log"] {
        tail := ReadTailText(LOG_DIR . "\" . name, 262144)
        r .= nl . "== " . name . " (tail) ==" . nl
        if (Trim(tail) != "")
            r .= RTrim(tail, "`r`n") . nl
        else
            r .= "(empty or missing)" . nl
    }
    legacy := ReadTailText(A_Temp . "\sober-stt.log", 65536)
    if (Trim(legacy) != "")
        r .= nl . "== legacy sober-stt.log (tail) ==" . nl . RTrim(legacy, "`r`n") . nl
    return r
}

; Writes %APPDATA%\SOBER-STT-8GB\exports\sober-stt-diagnostics-<stamp>.txt,
; copies the path to the clipboard and reveals the file in Explorer. Local
; only, never uploads. Returns the path, or "" on failure.
ExportDiagnostics() {
    global EXPORT_DIR
    try {
        if !DirExist(EXPORT_DIR)
            DirCreate(EXPORT_DIR)
        stamp := FormatTime(, "yyyyMMdd-HHmmss")
        path := EXPORT_DIR . "\sober-stt-diagnostics-" . stamp . ".txt"
        report := BuildDiagnosticsReport()
        if FileExist(path)
            FileDelete(path)
        FileAppend(report, path, "UTF-8-RAW")
        if !FileExist(path)
            throw Error("diagnostics file was not created")
        try {
            A_Clipboard := path
        } catch as e {
            LogWarn("APP", "diagnostics path not copied: " . e.Message)
        }
        try Run('explorer.exe /select,"' . path . '"')
        catch as e {
            LogWarn("APP", "diagnostics reveal failed: " . e.Message)
        }
        LogInfo("APP", "diagnostics exported: " . path . " bytes=" . FileGetSize(path))
        return path
    } catch as e {
        LogError("APP", "diagnostics export failed: " . e.Message)
        return ""
    }
}

OpenTempDir(*) {
    dir := ""
    try {
        h := HttpGet("/health")
        if (RegExMatch(h, '"tmpDir"\s*:\s*"((?:[^"\\]|\\.)*)"', &m))
            dir := StrReplace(m[1], "\\", "\")
    } catch {
    }
    if (dir = "")
        dir := A_Temp
    try Run(dir)
}

CopyLastTranscript(*) {
    r := HttpGet("/last")
    if (r = "" || InStr(r, '"ok":false')) {
        try TrayTip(T("msg.nolast"), "SOBER-STT", "Icon!")
        return
    }
    if (RegExMatch(r, '"text"\s*:\s*"((?:[^"\\]|\\.)*)"', &m)) {
        t := JsonUnescape(m[1])
        try {
            A_Clipboard := t
            TrayTip(T("msg.copied"), "SOBER-STT")
        }
    }
}

; ---- Tray menu -------------------------------------------------------------
; Rebuilt on boot and on every language switch, so all labels follow T().
; The warm/autostart checks are reapplied here too (persisted elsewhere).
global LangMenu := Menu()

BuildTrayMenu() {
    global LangMenu
    global ActiveLang, warm
    A_TrayMenu.Delete()
    A_TrayMenu.Add(T("menu.warm"), ToggleWarm)
    A_TrayMenu.Add(T("menu.autostart"), ToggleAutostart)
    LangMenu.Delete()
    for code in ["en", "pt", "fr", "es"] {
        LangMenu.Add(LANG[code]["lang.name"], SetLanguage.Bind(code))
        if (code = ActiveLang)
            LangMenu.Check(LANG[code]["lang.name"])
    }
    A_TrayMenu.Add(T("menu.lang"), LangMenu)
    A_TrayMenu.Add()
    A_TrayMenu.Add(T("menu.folder"), (*) => Run(A_ScriptDir))
    A_TrayMenu.Add(T("menu.temp"), OpenTempDir)
    A_TrayMenu.Add(T("menu.copylast"), CopyLastTranscript)
    A_TrayMenu.Add(T("menu.export"), TrayExport)
    A_TrayMenu.Add(T("menu.help"), ShowHelp)
    A_TrayMenu.Add(T("menu.exit"), ExitVoice)
    if (warm)
        A_TrayMenu.Check(T("menu.warm"))
    if (IsAutostart())
        A_TrayMenu.Check(T("menu.autostart"))
}

; ---- Gesture: double-tap and hold CapsLock ---------------------------------
; "~" lets CapsLock pass through natively; we only observe down/up.
~CapsLock:: {
    global lastTapUp, armed, downTime, keyDown
    if (keyDown)                          ; CapsLock auto-repeat: ignore
        return
    keyDown := true
    downTime := A_TickCount
    Dbg("down armed=" . armed . " gap=" . (lastTapUp ? (downTime - lastTapUp) : -1))
    if (lastTapUp && (downTime - lastTapUp) <= GAP) {
        armed := true
        lastTapUp := 0
        SetTimer(DoStart, -10)            ; start recording on press
    }
}

~CapsLock Up:: {
    global lastTapUp, armed, downTime, keyDown
    keyDown := false
    held := A_TickCount - downTime
    Dbg("up held=" . held . " armed=" . armed)
    if (armed) {
        armed := false
        if (held >= HOLD_MIN) {
            SetState("proc")
            SetTimer(DoPipeline, -10)     ; process + paste
        } else {
            SetTimer(DoCancel, -10)       ; plain double-tap: cancel
        }
    } else {
        lastTapUp := (held <= TAP_MAX) ? A_TickCount : 0
    }
}

; ---- Emergency cancel ------------------------------------------------------
; Esc aborts a recording while the overlay shows it (same as a short
; double-tap). Guarded to the recording phase so Esc keeps working in the
; focused app at any other time.
EscCancels() {
    global OVL, PHASEF
    try {
        if (!IsObject(OVL) || !OVL.Visible)
            return false
        if (!FileExist(PHASEF))
            return false
        return Trim(FileRead(PHASEF)) = "recording"
    } catch {
        return false
    }
}
#HotIf EscCancels()
Esc:: {
    Dbg("esc-cancel")
    SetTimer(DoCancel, -10)
    SetState("idle")
}
#HotIf

; ---- Boot ------------------------------------------------------------------
; OnExit does not run for a hard kill, but normal exit closes the runner.
OnExit((*) => (LogInfo("APP", "tray exiting"), StopRunner(), 0))
LogBootHeader()
Dbg("boot")
EnsureRunner()
RefreshTmpPaths()
; Restore persisted choices: warm toggle, UI language, autostart check.
; (Autostart itself lives in HKCU\...\Run; here we only re-check the menu.)
; Migrates the pre-installer warm.state that lived next to the script.
try {
    if (!FileExist(WARMF) && FileExist(A_ScriptDir "\warm.state")) {
        if (!DirExist(STATE_DIR))
            DirCreate(STATE_DIR)
        FileMove(A_ScriptDir "\warm.state", WARMF)
    }
} catch {
}
try {
    if (FileExist(LOCALEF) && Trim(FileRead(LOCALEF)) != "") {
        code := Trim(FileRead(LOCALEF))
        if (code = "en" || code = "pt" || code = "fr" || code = "es")
            ActiveLang := code
    }
} catch {
}
LogInfo("CFG", "language=" . ActiveLang)
BuildTrayMenu()
try {
    if (FileExist(WARMF) && Trim(FileRead(WARMF)) = "1") {
        warm := true
        HttpPost("/warm", 5000, '{"enabled":true}')
        A_TrayMenu.Check(T("menu.warm"))
    }
} catch {
}
LogInfo("CFG", "keep model loaded=" . (warm ? "true" : "false") . " | start with Windows=" . (IsAutostart() ? "true" : "false"))
SetState("idle")
LogInfo("APP", "ready")
