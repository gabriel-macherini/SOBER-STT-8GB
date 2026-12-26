param()
# Regenerate installer/generated-downloads.iss from installer/downloads.json,
# then compile installer/sober-stt.iss with Inno Setup 6.
#
#   pwsh tools/build-installer.ps1
#
# Output: dist/SOBER-STT-Setup-<version>.exe
$ErrorActionPreference = "Stop"
$ROOT = Split-Path (Split-Path $MyInvocation.MyCommand.Path -Parent) -Parent
$INSTALLER = Join-Path $ROOT "installer"

$ISCC = @(
  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
  (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe")
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (!$ISCC) {
  $ISCC = (Get-Command iscc -ErrorAction SilentlyContinue).Source
}
if (!$ISCC) { throw "ISCC not found (winget install JRSoftware.InnoSetup)" }

$manifest = Get-Content (Join-Path $INSTALLER "downloads.json") -Raw -Encoding utf8 | ConvertFrom-Json
$items = $manifest.items

function Q($s) { return ($s -replace "'", "''") }

$pas = New-Object System.Text.StringBuilder
[void]$pas.AppendLine("{ Generated from downloads.json by tools/build-installer.ps1. Do not edit. }")
[void]$pas.AppendLine("const")
[void]$pas.AppendLine("  DownloadCount = $($items.Count);")
[void]$pas.AppendLine("")

[void]$pas.AppendLine("function DownloadBackend(I: Integer): String;")
[void]$pas.AppendLine("begin")
[void]$pas.AppendLine("  case I of")
for ($i = 0; $i -lt $items.Count; $i++) {
  $b = if ($items[$i].backend) { $items[$i].backend } else { "" }
  [void]$pas.AppendLine("    ${i}: Result := '$(Q $b)';")
}
[void]$pas.AppendLine("  else Result := '';")
[void]$pas.AppendLine("  end;")
[void]$pas.AppendLine("end;")
[void]$pas.AppendLine("")

foreach ($fn in @("Label", "Version", "File", "Url", "DestSub", "CheckFile", "Sha256")) {
  [void]$pas.AppendLine("function Download$fn(I: Integer): String;")
  [void]$pas.AppendLine("begin")
  [void]$pas.AppendLine("  case I of")
  for ($i = 0; $i -lt $items.Count; $i++) {
    $v = switch ($fn) {
      "Label" { $items[$i].label }
      "Version" { $items[$i].version }
      "File" { $items[$i].file }
      "Url" { $items[$i].url }
      "DestSub" { $items[$i].dest }
      "CheckFile" { $items[$i].checkFile }
      "Sha256" { $items[$i].sha256 }
    }
    if ($null -eq $v) { $v = "" }
    [void]$pas.AppendLine("    ${i}: Result := '$(Q $v)';")
  }
  [void]$pas.AppendLine("  else Result := '';")
  [void]$pas.AppendLine("  end;")
  [void]$pas.AppendLine("end;")
  [void]$pas.AppendLine("")
}
[void]$pas.AppendLine("function DownloadExtract(I: Integer): Boolean;")
[void]$pas.AppendLine("begin")
[void]$pas.AppendLine("  case I of")
for ($i = 0; $i -lt $items.Count; $i++) {
  if ($items[$i].extract) { [void]$pas.AppendLine("    ${i}: Result := True;") }
}
[void]$pas.AppendLine("  else Result := False;")
[void]$pas.AppendLine("  end;")
[void]$pas.AppendLine("end;")
[void]$pas.AppendLine("")

[void]$pas.AppendLine("function DownloadSelected(I: Integer; const Backend: String): Boolean;")
[void]$pas.AppendLine("begin")
[void]$pas.AppendLine("  Result := (DownloadBackend(I) = '') or (DownloadBackend(I) = Backend);")
[void]$pas.AppendLine("end;")
[void]$pas.AppendLine("")

foreach ($lang in @("En", "Pt", "Fr", "Es")) {
  $key = "label_" + $lang.ToLower()
  [void]$pas.AppendLine("function DownloadName$lang(I: Integer): String;")
  [void]$pas.AppendLine("begin")
  [void]$pas.AppendLine("  case I of")
  for ($i = 0; $i -lt $items.Count; $i++) {
    $v = $items[$i].$key
    if ($null -eq $v) { $v = $items[$i].label }
    [void]$pas.AppendLine("    ${i}: Result := '$(Q $v)';")
  }
  [void]$pas.AppendLine("  else Result := '';")
  [void]$pas.AppendLine("  end;")
  [void]$pas.AppendLine("end;")
  [void]$pas.AppendLine("")
  [void]$pas.AppendLine("function DownloadList$lang(const Backend: String): String;")
  [void]$pas.AppendLine("var")
  [void]$pas.AppendLine("  I: Integer;")
  [void]$pas.AppendLine("begin")
  [void]$pas.AppendLine("  Result := '';")
  [void]$pas.AppendLine("  for I := 0 to DownloadCount - 1 do")
  [void]$pas.AppendLine("    if DownloadSelected(I, Backend) then")
  [void]$pas.AppendLine("    begin")
  [void]$pas.AppendLine("      if Result <> '' then Result := Result + #13#10;")
  [void]$pas.AppendLine("      Result := Result + '  - ' + DownloadName$lang(I) + ': ' + DownloadVersion(I);")
  [void]$pas.AppendLine("    end;")
  [void]$pas.AppendLine("end;")
  [void]$pas.AppendLine("")
}

[void]$pas.AppendLine("function DownloadListText(const Backend: String): String;")
[void]$pas.AppendLine("begin")
[void]$pas.AppendLine("  if ActiveLanguage() = 'fr' then Result := DownloadListFr(Backend)")
[void]$pas.AppendLine("  else if ActiveLanguage() = 'es' then Result := DownloadListEs(Backend)")
[void]$pas.AppendLine("  else if ActiveLanguage() = 'en' then Result := DownloadListEn(Backend)")
[void]$pas.AppendLine("  else Result := DownloadListPt(Backend);")
[void]$pas.AppendLine("end;")

$out = Join-Path $INSTALLER "generated-downloads.iss"
[IO.File]::WriteAllText($out, $pas.ToString(), (New-Object Text.UTF8Encoding $true))
Write-Host "wrote generated-downloads.iss ($($items.Count) items)"

$sharedBytes = [int64](($items | Where-Object { -not $_.backend } | Measure-Object installedBytes -Sum).Sum)
$maxBackendBytes = [int64](($items | Where-Object { $_.backend } |
  Group-Object backend |
  ForEach-Object { ($_.Group | Measure-Object installedBytes -Sum).Sum } |
  Measure-Object -Maximum).Maximum)
$total = $sharedBytes + $maxBackendBytes
$defs = "#define DownloadTotalBytes $total`r`n"
[IO.File]::WriteAllText((Join-Path $INSTALLER "generated-downloads-defs.iss"), $defs, (New-Object Text.UTF8Encoding $true))
Write-Host "total installed bytes (largest backend): $total"

Write-Host "== compiling installer"
& $ISCC (Join-Path $INSTALLER "sober-stt.iss")
if ($LASTEXITCODE -ne 0) { throw "ISCC failed ($LASTEXITCODE)" }
Write-Host "== OK"
