; SOBER-STT-8GB installer (Inno Setup 6).
;
; One click: picks a folder, asks about Desktop/Start icons + Windows
; autostart, picks the GPU backend (CUDA 12.4 default for NVIDIA, CUDA 13.5
; experimental for RTX 50, Vulkan experimental for AMD/Intel; downloads only
; the selected backend + models listed in downloads.json), extracts them into
; place, and leaves the app ready to dictate.
;
; Build with:  pwsh tools/build-installer.ps1
; (regenerates generated-downloads.iss, then runs ISCC on this file)

#define AppVersion "1.2.2"
#define DistDir "..\dist\SOBER-STT"

#include "generated-downloads-defs.iss"

[Setup]
AppId={{3B075193-1973-403F-AEE4-5DF4B41E28C7}
AppName=SOBER-STT
AppVersion={#AppVersion}
AppPublisher=Sober
DefaultDirName={localappdata}\SOBER-STT-8GB
DefaultGroupName=SOBER-STT
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
OutputDir=..\dist
OutputBaseFilename=SOBER-STT-Setup-{#AppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
SetupIconFile=..\voice-idle.ico
UninstallDisplayIcon={app}\SOBER-STT.exe
; Real disk need: staged app + models + the largest backend in downloads.json
ExtraDiskSpaceRequired={#DownloadTotalBytes}
; ~2.6 GB (Vulkan) or ~3.3 GB (CUDA) to download, allow resuming a slow first install
AllowCancelDuringInstall=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
; pt-BR vendored (official Inno pt is pt-PT): upstream at
; https://github.com/jrsoftware/issrc/blob/main/Files/Languages/BrazilianPortuguese.isl
Name: "pt"; MessagesFile: "Languages\BrazilianPortuguese.isl"
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
en.TDesktop=Create a Desktop icon
pt.TDesktop=Criar ícone na Área de Trabalho
fr.TDesktop=Créer une icône sur le Bureau
es.TDesktop=Crear un icono en el Escritorio
en.TStartMenu=Create a Start Menu entry
pt.TStartMenu=Criar entrada no Menu Iniciar
fr.TStartMenu=Créer une entrée dans le menu Démarrer
es.TStartMenu=Crear una entrada en el menú Inicio
en.TAutostart=Start with Windows
pt.TAutostart=Iniciar com o Windows
fr.TAutostart=Démarrer avec Windows
es.TAutostart=Iniciar con Windows
en.GroupIcons=Icons:
pt.GroupIcons=Ícones:
fr.GroupIcons=Icônes :
es.GroupIcons=Iconos:
en.GroupStartup=Startup:
pt.GroupStartup=Inicialização:
fr.GroupStartup=Démarrage :
es.GroupStartup=Inicio:
en.RunNow=Launch SOBER-STT now
pt.RunNow=Iniciar o SOBER-STT agora
fr.RunNow=Lancer SOBER-STT maintenant
es.RunNow=Iniciar SOBER-STT ahora
en.MemoDownloads=What will be downloaded (items already in the folder are skipped):
pt.MemoDownloads=O que será baixado (pulando o que já existe na pasta):
fr.MemoDownloads=Ce qui sera téléchargé (l'existant est ignoré) :
es.MemoDownloads=Lo que se descargará (se omite lo existente):
en.BackendTitle=GPU backend
pt.BackendTitle=Backend da GPU
fr.BackendTitle=Backend GPU
es.BackendTitle=Backend de GPU
en.BackendDesc=Only the selected GPU backend is downloaded; models are shared. Rerun the installer later to switch backends.
pt.BackendDesc=Só o backend escolhido da GPU é baixado; os modelos são compartilhados. Rode o instalador de novo depois para trocar de backend.
fr.BackendDesc=Seul le backend GPU choisi est téléchargé ; les modèles sont communs. Relancez l'installateur plus tard pour changer de backend.
es.BackendDesc=Solo se descarga el backend de GPU elegido; los modelos son compartidos. Ejecute el instalador de nuevo más tarde para cambiar de backend.
en.BackendDetected=Detected GPU:
pt.BackendDetected=GPU detectada:
fr.BackendDetected=GPU détecté :
es.BackendDetected=GPU detectada:
en.BackendCuda124=CUDA 12.4 - NVIDIA GTX 10xx to RTX 40xx (default)
pt.BackendCuda124=CUDA 12.4 - NVIDIA GTX 10xx até RTX 40xx (padrão)
fr.BackendCuda124=CUDA 12.4 - NVIDIA GTX 10xx à RTX 40xx (par défaut)
es.BackendCuda124=CUDA 12.4 - NVIDIA GTX 10xx a RTX 40xx (predeterminado)
en.BackendCuda135=CUDA 13.5 (experimental) - NVIDIA RTX 50 (driver R620+)
pt.BackendCuda135=CUDA 13.5 (experimental) - NVIDIA RTX 50 (driver R620+)
fr.BackendCuda135=CUDA 13.5 (expérimental) - NVIDIA RTX 50 (pilote R620+)
es.BackendCuda135=CUDA 13.5 (experimental) - NVIDIA RTX 50 (driver R620+)
en.BackendVulkan=Vulkan (experimental) - AMD Radeon / Intel Arc; also works on NVIDIA
pt.BackendVulkan=Vulkan (experimental) - AMD Radeon / Intel Arc; também funciona em NVIDIA
fr.BackendVulkan=Vulkan (expérimental) - AMD Radeon / Intel Arc ; fonctionne aussi sur NVIDIA
es.BackendVulkan=Vulkan (experimental) - AMD Radeon / Intel Arc; también funciona en NVIDIA
en.BackendRtx50Note=RTX 50 (Blackwell) detected: CUDA 13.5 (experimental) is the recommended choice. CUDA 12.4 builds do not include kernels for this GPU.
pt.BackendRtx50Note=RTX 50 (Blackwell) detectada: CUDA 13.5 (experimental) é a escolha recomendada. Os builds CUDA 12.4 não têm kernels para esta GPU.
fr.BackendRtx50Note=RTX 50 (Blackwell) détectée : CUDA 13.5 (expérimental) est le choix recommandé. Les builds CUDA 12.4 n'incluent pas de kernels pour ce GPU.
es.BackendRtx50Note=RTX 50 (Blackwell) detectada: CUDA 13.5 (experimental) es la opción recomendada. Los builds CUDA 12.4 no incluyen kernels para esta GPU.
en.BackendDriverOld=Driver %s is older than R620: CUDA 13.5 needs R620 or newer, so Vulkan (experimental) is preselected.
pt.BackendDriverOld=Driver %s é anterior ao R620: o CUDA 13.5 precisa do R620 ou mais novo, então Vulkan (experimental) vem pré-selecionado.
fr.BackendDriverOld=Le pilote %s est antérieur à R620 : CUDA 13.5 exige R620 ou plus récent, donc Vulkan (expérimental) est présélectionné.
es.BackendDriverOld=El driver %s es anterior a R620: CUDA 13.5 necesita R620 o más nuevo, por lo que Vulkan (experimental) queda preseleccionado.
en.BackendVulkanNote=AMD Radeon and Intel Arc use the Vulkan (experimental) build. Support is experimental and being tested; integrated Intel GPUs are not officially supported.
pt.BackendVulkanNote=AMD Radeon e Intel Arc usam o build Vulkan (experimental). O suporte é experimental e está em teste; GPUs integradas Intel não são suportadas oficialmente.
fr.BackendVulkanNote=AMD Radeon et Intel Arc utilisent le build Vulkan (expérimental). Le support est expérimental et en cours de test ; les GPU Intel intégrés ne sont pas pris en charge officiellement.
es.BackendVulkanNote=AMD Radeon e Intel Arc usan el build Vulkan (experimental). El soporte es experimental y está en pruebas; las GPU Intel integradas no son compatibles oficialmente.
en.BackendUnknownNote=No supported GPU was detected. Choose the backend that matches your hardware; dictation may not work until the right GPU and driver are present.
pt.BackendUnknownNote=Nenhuma GPU suportada foi detectada. Escolha o backend que combina com o seu hardware; o ditado pode não funcionar sem a GPU e o driver certos.
fr.BackendUnknownNote=Aucun GPU pris en charge détecté. Choisissez le backend adapté à votre matériel ; la dictée risque de ne pas fonctionner sans le bon GPU et pilote.
es.BackendUnknownNote=No se detectó una GPU compatible. Elija el backend que corresponda a su hardware; el dictado puede no funcionar sin la GPU y el driver correctos.
en.GpuNone=No NVIDIA, AMD or Intel GPU was detected. You can choose a backend on the next page, but dictation may not work on this machine. Install anyway?
pt.GpuNone=Nenhuma GPU NVIDIA, AMD ou Intel foi detectada. Você pode escolher um backend na próxima página, mas o ditado pode não funcionar nesta máquina. Instalar mesmo assim?
fr.GpuNone=Aucun GPU NVIDIA, AMD ou Intel détecté. Vous pouvez choisir un backend à la page suivante, mais la dictée risque de ne pas fonctionner sur cette machine. Installer quand même ?
es.GpuNone=No se detectó GPU NVIDIA, AMD o Intel. Puede elegir un backend en la página siguiente, pero el dictado puede no funcionar en esta máquina. ¿Instalar igualmente?
en.GpuOld=%s looks too old for the bundled CUDA 12 builds (GTX 10xx / Quadro P-series or newer required), so CUDA will not run. You can choose Vulkan (experimental) on the next page. Install anyway?
pt.GpuOld=%s parece antiga demais para os builds CUDA 12 incluídos (GTX 10xx / Quadro série P ou mais nova), então o CUDA não vai rodar. Você pode escolher Vulkan (experimental) na próxima página. Instalar mesmo assim?
fr.GpuOld=%s semble trop ancien pour les binaires CUDA 12 inclus (GTX 10xx / Quadro série P ou plus récent requis), donc CUDA ne fonctionnera pas. Vous pouvez choisir Vulkan (expérimental) à la page suivante. Installer quand même ?
es.GpuOld=%s parece demasiado antigua para los binarios CUDA 12 incluidos (se requiere GTX 10xx / Quadro serie P o posterior), así que CUDA no funcionará. Puede elegir Vulkan (experimental) en la página siguiente. ¿Instalar igualmente?
en.GpuSmall=%s reports only %d MB VRAM (6+ GB recommended for the bundled models). Large models may spill to RAM or fail to load. Continue anyway?
pt.GpuSmall=%s tem apenas %d MB de VRAM (recomendado 6+ GB para os modelos incluídos). Modelos grandes podem estourar para RAM ou falhar. Continuar mesmo assim?
fr.GpuSmall=%s ne rapporte que %d Mo de VRAM (6+ Go recommandés). Les gros modèles risquent de déborder en RAM ou d'échouer. Continuer quand même ?
es.GpuSmall=%s solo reporta %d MB de VRAM (recomendados 6+ GB). Los modelos grandes pueden desbordar a RAM o fallar. ¿Continuar igualmente?
en.DlAborted=Download interrupted. Run the installer again: finished items are kept.
pt.DlAborted=Download interrompido. Rode o instalador de novo: o que já baixou é aproveitado.
fr.DlAborted=Téléchargement interrompu. Relancez l'installateur : les éléments terminés sont conservés.
es.DlAborted=Descarga interrumpida. Ejecute el instalador de nuevo: lo terminado se conserva.
en.DlFailed=Download of
pt.DlFailed=Falha no download de
fr.DlFailed=Échec du téléchargement de
es.DlFailed=Falló la descarga de
en.DlRetry=Run the installer again: finished items are kept.
pt.DlRetry=Rode o instalador de novo: o que já baixou é aproveitado.
fr.DlRetry=Relancez l'installateur : les éléments terminés sont conservés.
es.DlRetry=Ejecute el instalador de nuevo: lo terminado se conserva.
en.SaveFailed=Could not save
pt.SaveFailed=Não consegui salvar
fr.SaveFailed=Impossible d'enregistrer
es.SaveFailed=No se pudo guardar
en.Incomplete=Incomplete install, failed to verify:
pt.Incomplete=Instalação incompleta, faltou verificar:
fr.Incomplete=Installation incomplète, vérification échouée :
es.Incomplete=Instalación incompleta, no se pudo verificar:
en.UninstQ=Also delete the downloaded models (~2.5 GB)?
pt.UninstQ=Apagar também os modelos baixados (~2,5 GB)?
fr.UninstQ=Supprimer aussi les modèles téléchargés (~2,5 Go) ?
es.UninstQ=¿Eliminar también los modelos descargados (~2,5 GB)?
en.UninstQ2=Say No to keep them and speed up a future reinstall.
pt.UninstQ2=Diga Não para manter e acelerar uma futura reinstalação.
fr.UninstQ2=Répondez Non pour les garder et accélérer une réinstallation.
es.UninstQ2=Diga No para conservarlos y acelerar una reinstalación.
en.UninstState=Also remove settings (language, toggles)?
pt.UninstState=Remover também as preferências (idioma, toggles)?
fr.UninstState=Supprimer aussi les préférences (langue, options) ?
es.UninstState=¿Eliminar también las preferencias (idioma, opciones)?
en.BackendBusy=Could not stop the installed llama-server or remove the old GPU backend files. Close SOBER-STT and run the installer again.
pt.BackendBusy=Não foi possível parar o llama-server instalado nem remover os arquivos do backend antigo. Feche o SOBER-STT e rode o instalador de novo.
fr.BackendBusy=Impossible d'arrêter le llama-server installé ou de supprimer les anciens fichiers du backend GPU. Fermez SOBER-STT et relancez l'installateur.
es.BackendBusy=No se pudo detener el llama-server instalado ni eliminar los archivos del backend anterior. Cierre SOBER-STT y vuelva a ejecutar el instalador.

[Tasks]
Name: "desktopicon"; Description: "{cm:TDesktop}"; GroupDescription: "{cm:GroupIcons}"; Flags: checkedonce
Name: "startmenu"; Description: "{cm:TStartMenu}"; GroupDescription: "{cm:GroupIcons}"; Flags: checkedonce
Name: "autostart"; Description: "{cm:TAutostart}"; GroupDescription: "{cm:GroupStartup}"; Flags: unchecked

[Dirs]
Name: "{app}\models"
Name: "{app}\bin\llama"

[Files]
Source: "{#DistDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autodesktop}\SOBER-STT"; Filename: "{app}\SOBER-STT.exe"; Tasks: desktopicon
Name: "{group}\SOBER-STT"; Filename: "{app}\SOBER-STT.exe"; Tasks: startmenu
Name: "{group}\Desinstalar SOBER-STT"; Filename: "{uninstallexe}"; Tasks: startmenu

[Registry]
Root: HKCU; Subkey: "SOFTWARE\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "SOBER-STT"; ValueData: """{app}\SOBER-STT.exe"""; Flags: uninsdeletevalue; Tasks: autostart

[UninstallDelete]
; Binaries fetched at install time (not part of [Files])
Type: filesandordirs; Name: "{app}\bin"

[Run]
Filename: "{app}\SOBER-STT.exe"; Description: "{cm:RunNow}"; Flags: postinstall nowait skipifsilent unchecked

[Code]
#include "generated-downloads.iss"

var
  DownloadPage: TDownloadWizardPage;
  BackendPage: TInputOptionWizardPage;
  GpuVendor, GpuName, GpuDriver, GpuCompute: String;
  GpuVramMB: Integer;
  GpuDriverKnown: Boolean;
  EnvBackend: String;
  SelectedBackend: String;
  Opt0, Opt1, Opt2: String;
  OptCount: Integer;

const
  MIN_VRAM_MB = 6144; { 6 GB: Qwen3-ASR needs headroom on top }
  BACKEND_MARKER = 'bin\llama\.backend';

function BoolText(B: Boolean): String;
begin
  if B then Result := 'yes' else Result := 'no';
end;

function CsvField(const S: String; Index: Integer): String;
var
  I, N, Start: Integer;
begin
  Result := '';
  N := 0;
  Start := 1;
  for I := 1 to Length(S) do
    if S[I] = ',' then
    begin
      if N = Index then
      begin
        Result := Trim(Copy(S, Start, I - Start));
        Exit;
      end;
      Inc(N);
      Start := I + 1;
    end;
  if N = Index then
    Result := Trim(Copy(S, Start, Length(S) - Start + 1));
end;

function DriverMajor(const Driver: String): Integer;
var
  I: Integer;
begin
  I := Pos('.', Driver);
  if I > 0 then
    Result := StrToIntDef(Copy(Driver, 1, I - 1), -1)
  else
    Result := StrToIntDef(Trim(Driver), -1);
end;

function ComputeAtLeast(const Compute: String; MinMajor, MinMinor: Integer): Boolean;
var
  Maj, Min, I: Integer;
begin
  Result := False;
  if Compute = '' then Exit;
  I := Pos('.', Compute);
  if I > 0 then
  begin
    Maj := StrToIntDef(Copy(Compute, 1, I - 1), -1);
    Min := StrToIntDef(Copy(Compute, I + 1, Length(Compute)), -1);
  end
  else
  begin
    Maj := StrToIntDef(Trim(Compute), -1);
    Min := 0;
  end;
  Result := (Maj > MinMajor) or ((Maj = MinMajor) and (Min >= MinMinor));
end;

function Cuda135DriverOk(): Boolean;
var
  Major: Integer;
begin
  if not GpuDriverKnown then
  begin
    Result := True;
    Exit;
  end;
  Major := DriverMajor(GpuDriver);
  Result := (Major < 0) or (Major >= 620);
end;

{ Detects NVIDIA (nvidia-smi, exact) and AMD/Intel (WMI, name + driver).
  Prefers a discrete NVIDIA GPU over integrated AMD/Intel adapters. }
procedure DetectGpu();
var
  WMI, Col, Item: Variant;
  I, Code, Best: Integer;
  VcName, SmiExe, SmiOut, Candidate: String;
  Smi: TExecOutput;
  Ran: Boolean;
begin
  GpuVendor := '';
  GpuName := '';
  GpuDriver := '';
  GpuCompute := '';
  GpuVramMB := -1;
  GpuDriverKnown := False;
  // Setup is 32-bit: the sysnative constant resolves to the 64-bit
  // System32 where nvidia-smi lives (it is not in SysWOW64).
  SmiExe := ExpandConstant('{sysnative}\nvidia-smi.exe');
  Ran := False;
  Code := -1;
  try
    Ran := ExecAndCaptureOutput(SmiExe,
      '--query-gpu=name,memory.total,driver_version,compute_cap --format=csv,noheader,nounits',
      '', SW_SHOWNORMAL, ewWaitUntilTerminated, Code, Smi);
  except
    Log('GPU nvidia-smi exception: ' + GetExceptionMessage);
  end;
  if Ran and (Code = 0) then
  begin
    for I := 0 to GetArrayLength(Smi.StdOut) - 1 do
    begin
      SmiOut := Trim(Smi.StdOut[I]);
      if SmiOut = '' then Continue;
      GpuName := CsvField(SmiOut, 0);
      if (GpuName <> '') and (Pos('NVIDIA', Uppercase(GpuName)) = 0) then
        GpuName := 'NVIDIA ' + GpuName;
      GpuVramMB := StrToIntDef(CsvField(SmiOut, 1), -1);
      GpuDriver := CsvField(SmiOut, 2);
      GpuCompute := CsvField(SmiOut, 3);
      if GpuName <> '' then
      begin
        GpuVendor := 'nvidia';
        GpuDriverKnown := GpuDriver <> '';
        Log('GPU nvidia-smi: ' + GpuName + ' vram=' + IntToStr(GpuVramMB) + ' driver=' + GpuDriver + ' compute=' + GpuCompute);
        Exit;
      end;
    end;
  end;
  Log('GPU nvidia-smi unavailable (ran=' + BoolText(Ran) + ' code=' + IntToStr(Code) + '); falling back to WMI');
  try
    WMI := CreateOleObject('WbemScripting.SWbemLocator');
    Col := WMI.ConnectServer('.', 'root\CIMV2').ExecQuery('SELECT Name, DriverVersion FROM Win32_VideoController');
    Best := 0;
    for I := 0 to Col.Count - 1 do
    begin
      Item := Col.ItemIndex(I);
      VcName := String(Item.Name);
      if Pos('MICROSOFT BASIC', Uppercase(VcName)) > 0 then Continue;
      if Pos('REMOTE DISPLAY', Uppercase(VcName)) > 0 then Continue;
      if Pos('NVIDIA', Uppercase(VcName)) > 0 then
      begin
        if Best < 3 then
        begin
          Best := 3;
          Candidate := 'nvidia';
          GpuName := VcName;
          GpuDriver := String(Item.DriverVersion);
        end;
      end
      else if (Pos('AMD', Uppercase(VcName)) > 0) or (Pos('RADEON', Uppercase(VcName)) > 0) then
      begin
        if Best < 2 then
        begin
          Best := 2;
          Candidate := 'amd';
          GpuName := VcName;
          GpuDriver := String(Item.DriverVersion);
        end;
      end
      else if Pos('INTEL', Uppercase(VcName)) > 0 then
      begin
        if Best < 1 then
        begin
          Best := 1;
          Candidate := 'intel';
          GpuName := VcName;
          GpuDriver := String(Item.DriverVersion);
        end;
      end;
    end;
    if Best > 0 then
      GpuVendor := Candidate;
  except
  end;
  if GpuVendor <> '' then
    Log('GPU WMI: ' + GpuVendor + ' ' + GpuName + ' driver=' + GpuDriver)
  else
    Log('GPU not detected');
end;

{ Pre-Pascal families: no CUDA 12 support in the bundled builds. Unknown
  future names default to compatible (no false alarm on new cards). }
function IsOldGpu(const GpuName: String): Boolean;
var
  U: String;
begin
  U := Uppercase(GpuName);
  Result :=
    (Pos('GTX 4', U) > 0) or (Pos('GTX 5', U) > 0) or
    (Pos('GTX 6', U) > 0) or (Pos('GTX 7', U) > 0) or
    (Pos('GTX 9', U) > 0) or (Pos('GT 4', U) > 0) or
    (Pos('GT 6', U) > 0) or (Pos('GT 7', U) > 0) or
    (Pos('GT 9', U) > 0) or (Pos('QUADRO K', U) > 0) or
    (Pos('QUADRO M', U) > 0) or (Pos('QUADRO FX', U) > 0) or
    (Pos('TESLA K', U) > 0) or (Pos('TESLA M', U) > 0) or
    (Pos('GRID K', U) > 0) or (Pos('FERMI', U) > 0) or
    (Pos('KEPLER', U) > 0) or (Pos('MAXWELL', U) > 0);
end;

function InitializeSetup(): Boolean;
begin
  Result := True;
  SelectedBackend := '';
  OptCount := 0;
  Opt0 := '';
  Opt1 := '';
  Opt2 := '';
  DetectGpu();
  EnvBackend := Trim(Lowercase(GetEnv('SOBER_STT_BACKEND')));
  if (EnvBackend = 'cuda124') or (EnvBackend = 'cuda135') or (EnvBackend = 'vulkan') then
    SelectedBackend := EnvBackend;
  if GpuVendor = '' then
  begin
    if MsgBox(CustomMessage('GpuNone'), mbConfirmation, MB_YESNO) = IDNO then
      Result := False;
  end
  else if GpuVendor = 'nvidia' then
  begin
    if IsOldGpu(GpuName) then
    begin
      if MsgBox(Format(CustomMessage('GpuOld'), [GpuName]), mbConfirmation, MB_YESNO) = IDNO then
        Result := False;
    end
    else if (GpuVramMB >= 0) and (GpuVramMB < MIN_VRAM_MB) then
    begin
      if MsgBox(Format(CustomMessage('GpuSmall'), [GpuName, GpuVramMB]), mbConfirmation, MB_YESNO) = IDNO then
        Result := False;
    end;
  end;
end;

function OptionCode(Index: Integer): String;
begin
  case Index of
    0: Result := Opt0;
    1: Result := Opt1;
    2: Result := Opt2;
  else Result := '';
  end;
end;

procedure AddBackendOption(Code, LabelText: String);
begin
  if OptCount = 0 then Opt0 := Code
  else if OptCount = 1 then Opt1 := Code
  else if OptCount = 2 then Opt2 := Code;
  BackendPage.Add(LabelText);
  Inc(OptCount);
end;

function BackendSubCaption(): String;
var
  S: String;
begin
  if GpuVendor = '' then
  begin
    Result := CustomMessage('BackendUnknownNote');
    Exit;
  end;
  S := CustomMessage('BackendDetected') + ' ' + GpuName;
  if (GpuVendor = 'nvidia') and (GpuCompute <> '') then
    S := S + ' (compute ' + GpuCompute + ', driver ' + GpuDriver + ')'
  else if (GpuVendor = 'nvidia') and (GpuDriver <> '') then
    S := S + ' (driver ' + GpuDriver + ')';
  if GpuVendor = 'nvidia' then
  begin
    if ComputeAtLeast(GpuCompute, 12, 0) then
    begin
      if not Cuda135DriverOk() then
        S := S + #13#10 + Format(CustomMessage('BackendDriverOld'), [GpuDriver])
      else
        S := S + #13#10 + CustomMessage('BackendRtx50Note');
    end;
  end
  else if (GpuVendor = 'amd') or (GpuVendor = 'intel') then
    S := S + #13#10 + CustomMessage('BackendVulkanNote')
  else
    S := S + #13#10 + CustomMessage('BackendUnknownNote');
  Result := S;
end;

procedure InitializeWizard;
var
  DefaultIdx, I: Integer;
begin
  DownloadPage := CreateDownloadPage(SetupMessage(msgWizardPreparing), SetupMessage(msgPreparingDesc), nil);
  BackendPage := CreateInputOptionPage(wpSelectTasks,
    CustomMessage('BackendTitle'), CustomMessage('BackendDesc'), BackendSubCaption(), True, False);
  DefaultIdx := 0;
  if GpuVendor = 'nvidia' then
  begin
    if ComputeAtLeast(GpuCompute, 12, 0) then
    begin
      AddBackendOption('cuda135', CustomMessage('BackendCuda135'));
      AddBackendOption('vulkan', CustomMessage('BackendVulkan'));
      if not Cuda135DriverOk() then DefaultIdx := 1;
    end
    else
    begin
      AddBackendOption('cuda124', CustomMessage('BackendCuda124'));
      AddBackendOption('vulkan', CustomMessage('BackendVulkan'));
    end;
  end
  else if (GpuVendor = 'amd') or (GpuVendor = 'intel') then
  begin
    AddBackendOption('vulkan', CustomMessage('BackendVulkan'));
  end
  else
  begin
    AddBackendOption('cuda124', CustomMessage('BackendCuda124'));
    AddBackendOption('cuda135', CustomMessage('BackendCuda135'));
    AddBackendOption('vulkan', CustomMessage('BackendVulkan'));
    DefaultIdx := 2;
  end;
  for I := 0 to OptCount - 1 do
    if (EnvBackend <> '') and (OptionCode(I) = EnvBackend) then
      DefaultIdx := I;
  BackendPage.SelectedValueIndex := DefaultIdx;
  SelectedBackend := OptionCode(DefaultIdx);
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo,
  MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  Result := MemoDirInfo + NewLine + NewLine +
    CustomMessage('MemoDownloads') + NewLine +
    DownloadListText(SelectedBackend);
  if MemoTasksInfo <> '' then
    Result := Result + NewLine + NewLine + MemoTasksInfo;
end;

function InstalledBackend(): String;
var
  S: AnsiString;
begin
  Result := '';
  if LoadStringFromFile(ExpandConstant('{app}\') + BACKEND_MARKER, S) then
    Result := Trim(String(S));
  if Result = '' then
  begin
    { 1.2.0 and older had no marker: three CUDA 12.4 files are the signature. }
    if FileExists(ExpandConstant('{app}\bin\llama\llama-server.exe')) and
       FileExists(ExpandConstant('{app}\bin\llama\ggml-cuda.dll')) and
       FileExists(ExpandConstant('{app}\bin\llama\cublas64_12.dll')) then
      Result := 'cuda124';
  end;
end;

function NeedDownload(I: Integer): Boolean;
begin
  Result := False;
  if not DownloadSelected(I, SelectedBackend) then Exit;
  if FileExists(ExpandConstant('{app}\') + DownloadCheckFile(I)) then
  begin
    if DownloadBackend(I) = '' then Exit; { shared model already present }
    if InstalledBackend() = SelectedBackend then Exit; { same backend, item present }
  end;
  Result := True;
end;

function MissingCount(): Integer;
var
  I: Integer;
begin
  Result := 0;
  for I := 0 to DownloadCount - 1 do
    if NeedDownload(I) then
      Result := Result + 1;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  I, Idx: Integer;
  TmpFile, DestDir, DestFile, StageDir: String;
begin
  Result := True;
  if CurPageID = BackendPage.ID then
  begin
    Idx := BackendPage.SelectedValueIndex;
    if (Idx >= 0) and (Idx < OptCount) then
      SelectedBackend := OptionCode(Idx);
  end;
  if CurPageID = wpReady then
  begin
    if MissingCount() = 0 then
      Exit;
    StageDir := ExpandConstant('{app}\bin\_pending');
    { Downloads land directly in the target folder (models) or in bin\_pending
      (backend zips, so the old backend keeps working until extraction).
      Finished models are skipped on rerun. }
    ForceDirectories(ExpandConstant('{app}'));
    DownloadPage.Show;
    try
      for I := 0 to DownloadCount - 1 do
      begin
        if not NeedDownload(I) then
          Continue;
        DownloadPage.Clear;
        DownloadPage.Add(DownloadUrl(I), DownloadFile(I), DownloadSha256(I));
        try
          DownloadPage.Download;
        except
          if DownloadPage.AbortedByUser then
            MsgBox(CustomMessage('DlAborted'), mbInformation, MB_OK)
          else
            MsgBox(CustomMessage('DlFailed') + ' ' + DownloadLabel(I) + ': ' + GetExceptionMessage + #13#10 +
              CustomMessage('DlRetry'), mbError, MB_OK);
          Result := False;
          Exit;
        end;
        TmpFile := ExpandConstant('{tmp}\') + DownloadFile(I);
        if DownloadBackend(I) <> '' then
          DestDir := StageDir
        else
          DestDir := ExpandConstant('{app}\') + DownloadDestSub(I);
        ForceDirectories(DestDir);
        DestFile := DestDir + '\' + DownloadFile(I);
        Log('Saving ' + DownloadFile(I) + ' to ' + DestFile);
        if not CopyFile(TmpFile, DestFile, False) then
        begin
          Log('CopyFile failed: ' + TmpFile + ' -> ' + DestFile);
          MsgBox(CustomMessage('SaveFailed') + ' ' + DestFile + '. ' + CustomMessage('DlRetry'), mbError, MB_OK);
          Result := False;
          Exit;
        end;
        DeleteFile(TmpFile);
      end;
    finally
      DownloadPage.Hide;
    end;
  end;
end;

{ tar.exe (bsdtar, inbox since Windows 10 1803) extracts the backend zips.
  PowerShell's Expand-Archive picks up a PowerShell 7 module when PSModulePath
  lists it first, and that module breaks under Windows PowerShell 5.1. }
function ExtractZip(const ZipFile, DestDir: String): Boolean;
var
  Code: Integer;
  Ran: Boolean;
begin
  Ran := Exec(ExpandConstant('{sys}\tar.exe'), '-xf "' + ZipFile + '" -C "' + DestDir + '"',
    '', SW_HIDE, ewWaitUntilTerminated, Code);
  Log('Extract ' + ZipFile + ' -> ' + DestDir + ' ran=' + BoolText(Ran) + ' code=' + IntToStr(Code));
  Result := Ran and (Code = 0);
end;

function HardwareText(): String;
begin
  Result := 'vendor=' + GpuVendor + #13#10 +
            'name=' + GpuName + #13#10 +
            'driver=' + GpuDriver + #13#10 +
            'compute=' + GpuCompute + #13#10;
  if GpuVramMB >= 0 then
    Result := Result + 'vram_mb=' + IntToStr(GpuVramMB) + #13#10;
  Result := Result + 'backend=' + SelectedBackend + #13#10;
end;

{ Stops only llama-server.exe running from this install's bin\llama folder:
  never taskkill /IM, so another llama-server on the machine is left alone.
  Returns False if a matching process is still alive after taskkill. }
function StopInstalledLlama(): Boolean;
var
  Target: String;
  WMI, Col, Item: Variant;
  I, Attempt, Code, Killed, Pid: Integer;
  Path: String;
begin
  Target := Lowercase(ExpandConstant('{app}\bin\llama\llama-server.exe'));
  for Attempt := 1 to 20 do
  begin
    Killed := 0;
    try
      WMI := CreateOleObject('WbemScripting.SWbemLocator');
      Col := WMI.ConnectServer('.', 'root\CIMV2').ExecQuery(
        'SELECT ProcessId, ExecutablePath FROM Win32_Process WHERE Name = ''llama-server.exe''');
      for I := 0 to Col.Count - 1 do
      begin
        Item := Col.ItemIndex(I);
        Path := Lowercase(Trim(String(Item.ExecutablePath)));
        if Path <> Target then
          Continue;
        Pid := Integer(Item.ProcessId);
        Log('Stopping installed llama-server pid=' + IntToStr(Pid));
        Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /PID ' + IntToStr(Pid), '',
          SW_HIDE, ewWaitUntilTerminated, Code);
        Log('taskkill pid=' + IntToStr(Pid) + ' code=' + IntToStr(Code));
        Killed := Killed + 1;
      end;
    except
      Log('StopInstalledLlama WMI exception: ' + GetExceptionMessage);
    end;
    if Killed = 0 then
      Break;
    Sleep(250);
  end;
  Result := True;
  try
    WMI := CreateOleObject('WbemScripting.SWbemLocator');
    Col := WMI.ConnectServer('.', 'root\CIMV2').ExecQuery(
      'SELECT ProcessId, ExecutablePath FROM Win32_Process WHERE Name = ''llama-server.exe''');
    for I := 0 to Col.Count - 1 do
    begin
      Item := Col.ItemIndex(I);
      Path := Lowercase(Trim(String(Item.ExecutablePath)));
      if Path = Target then
      begin
        Log('llama-server still running pid=' + IntToStr(Integer(Item.ProcessId)));
        Result := False;
      end;
    end;
  except
    Log('StopInstalledLlama verify exception: ' + GetExceptionMessage);
    Result := False;
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  I: Integer;
  ZipFile, DestDir, Check, Failures, StageDir, Installed, LlamaDir: String;
  NeedSwitch: Boolean;
begin
  if CurStep = ssInstall then
  begin
    if not StopInstalledLlama() then
      RaiseException(CustomMessage('BackendBusy'));
    Exit;
  end;
  if CurStep <> ssPostInstall then
    Exit;
  Failures := '';
  StageDir := ExpandConstant('{app}\bin\_pending');
  Installed := InstalledBackend();
  NeedSwitch := Installed <> SelectedBackend;
  Log('Backend: selected=' + SelectedBackend + ' installed=' + Installed + ' switch=' + BoolText(NeedSwitch));
  if NeedSwitch then
  begin
    { Switching backend: stop the old server again in case something restarted
      it, then drop every old DLL so a Vulkan build never picks up stale CUDA
      libraries, or vice versa. Abort instead of mixing backends if removal
      fails. }
    if not StopInstalledLlama() then
      RaiseException(CustomMessage('BackendBusy'));
    LlamaDir := ExpandConstant('{app}\bin\llama');
    if (not DelTree(LlamaDir, True, True, True)) or DirExists(LlamaDir) then
    begin
      Log('BackendBusy: could not remove ' + LlamaDir);
      RaiseException(CustomMessage('BackendBusy'));
    end;
    ForceDirectories(LlamaDir);
  end;
  for I := 0 to DownloadCount - 1 do
  begin
    if not DownloadSelected(I, SelectedBackend) then
      Continue;
    Check := ExpandConstant('{app}\') + DownloadCheckFile(I);
    if DownloadBackend(I) <> '' then
    begin
      ZipFile := StageDir + '\' + DownloadFile(I);
      { Only extract when this backend's files are missing (fresh install or
        switch); a rerun on the same backend skips the download and this zip. }
      if FileExists(ZipFile) then
      begin
        DestDir := ExpandConstant('{app}\') + DownloadDestSub(I);
        ForceDirectories(DestDir);
        if ExtractZip(ZipFile, DestDir) then
          DeleteFile(ZipFile)
        else
          Log('Extract failed, keeping ' + ZipFile);
      end;
    end
    else if not FileExists(Check) then
    begin
      ZipFile := ExpandConstant('{app}\') + DownloadDestSub(I) + '\' + DownloadFile(I);
      if DownloadExtract(I) and FileExists(ZipFile) then
      begin
        DestDir := ExpandConstant('{app}\') + DownloadDestSub(I);
        if ExtractZip(ZipFile, DestDir) then
          DeleteFile(ZipFile)
        else
          Log('Extract failed, keeping ' + ZipFile);
      end;
    end;
    if not FileExists(Check) then
    begin
      Log('Missing after install: ' + Check);
      Failures := Failures + '  - ' + DownloadLabel(I) + ' (' + DownloadVersion(I) + ')' + #13#10;
    end;
  end;
  if Failures = '' then
    DelTree(StageDir, True, True, True);
  { Seed the tray UI language from the wizard choice (in-app switching
    overwrites this file afterwards). }
  ForceDirectories(ExpandConstant('{userappdata}\SOBER-STT-8GB'));
  SaveStringToFile(ExpandConstant('{userappdata}\SOBER-STT-8GB\locale'), ActiveLanguage(), False);
  { Hardware snapshot for the runner's diagnostic log header and export. }
  SaveStringToFile(ExpandConstant('{userappdata}\SOBER-STT-8GB\hardware.txt'), HardwareText(), False);
  if Failures = '' then
    SaveStringToFile(ExpandConstant('{app}\') + BACKEND_MARKER, SelectedBackend, False);
  if Failures <> '' then
    RaiseException(CustomMessage('Incomplete') + #13#10 + Failures +
      CustomMessage('DlRetry'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    if MsgBox(CustomMessage('UninstQ') + #13#10 +
      CustomMessage('UninstQ2'),
      mbConfirmation, MB_YESNO) = IDYES then
      DelTree(ExpandConstant('{app}\models'), True, True, True);
    if MsgBox(CustomMessage('UninstState'), mbConfirmation, MB_YESNO) = IDYES then
    begin
      DelTree(ExpandConstant('{userappdata}\SOBER-STT-8GB'), True, True, True);
      { NOTE: Use GetEnv, not the tmp constant (that one is the setup temp dir). }
      DeleteFile(GetEnv('TEMP') + '\sober-stt.token');
      DeleteFile(GetEnv('TEMP') + '\sober-stt.last.json');
      DeleteFile(GetEnv('TEMP') + '\sober-stt.log');
      DeleteFile(GetEnv('TEMP') + '\sober-stt.wav');
      DeleteFile(GetEnv('TEMP') + '\sober-stt.level');
      DeleteFile(GetEnv('TEMP') + '\sober-stt.phase');
    end;
  end;
end;
