# Wird von webapp-starten.cmd und webapp-wiederherstellen.cmd aufgerufen. Holt beim ersten Mal Node.js und PostgreSQL und startet das gewünschte Programm.
param([ValidateSet('start', 'wiederherstellen')][string]$Programm = 'start')
# Installiert nichts in Windows und braucht keine Administratorrechte. Alles liegt in %LOCALAPPDATA%\mein-staat.
# Diese Datei muss mit BOM gespeichert bleiben, sonst liest Windows PowerShell die Umlaute falsch.
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
# Nur die Module von Windows selbst. Aus PowerShell 7 heraus gestartet, kämen sonst unpassende dazu.
$env:PSModulePath = Join-Path $PSHOME 'Modules'

# Feste Versionen mit Prüfsumme des Herstellers. Nach einem Sicherheitsupdate Version UND Prüfsumme ändern.
# Node.js: https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
# PostgreSQL: https://get.enterprisedb.com/postgresql/postgresql-18.7-4-windows-x64-binaries.zip.sha256
$node = @{ Name = 'Node.js 24.24.0'; Ordner = 'node-24.24.0'; Groesse = '40 MB'
  Adresse = 'https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip'
  Summe = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
  Teile = @('node-v24.24.0-win-x64') }
$postgres = @{ Name = 'PostgreSQL 18.7'; Ordner = 'postgresql-18.7-4'; Groesse = '390 MB'
  Adresse = 'https://get.enterprisedb.com/postgresql/postgresql-18.7-4-windows-x64-binaries.zip'
  Summe = 'c9bf7cec5fc3943bd89a3212db22d23394b1b14fa021432395bd1cbd05e77347'
  Teile = @('pgsql/bin', 'pgsql/lib', 'pgsql/share') }

$wurzel = Split-Path -Parent $PSScriptRoot
$ablage = Join-Path $env:LOCALAPPDATA 'mein-staat'
$programme = Join-Path $ablage 'programme'
# Mit vollem Pfad, damit kein gleichnamiges Programm aus einem anderen Ordner startet.
$system = Join-Path $env:SystemRoot 'System32'
$curl = Join-Path $system 'curl.exe'
$tar = Join-Path $system 'tar.exe'

function Hole($paket) {
  $ziel = Join-Path $programme $paket.Ordner
  if (Test-Path -LiteralPath $ziel) { return $ziel }
  Write-Host "$($paket.Name) wird geladen ($($paket.Groesse)). Das passiert nur beim ersten Mal."
  $neu = "$ziel.neu"
  $zip = "$ziel.zip"
  Remove-Item -LiteralPath $neu, $zip -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Path $neu -Force | Out-Null
  & $curl --fail --location --proto '=https' --proto-redir '=https' --retry 3 --progress-bar --output $zip $paket.Adresse
  if ($LASTEXITCODE -ne 0) { throw "$($paket.Name) ließ sich nicht laden. Bitte die Internetverbindung prüfen und noch einmal starten." }
  if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $paket.Summe) {
    Remove-Item -LiteralPath $zip -Force
    throw "Die geladene Datei für $($paket.Name) stimmt nicht mit der Prüfsumme überein. Sie wurde gelöscht und nicht gestartet."
  }
  Write-Host "$($paket.Name) wird entpackt."
  & $tar -xf $zip -C $neu --strip-components 1 $paket.Teile
  if ($LASTEXITCODE -ne 0) { throw "$($paket.Name) ließ sich nicht entpacken. Ist genug Speicherplatz frei?" }
  Remove-Item -LiteralPath $zip -Force
  Move-Item -LiteralPath $neu -Destination $ziel # erst jetzt gilt es als vollständig
  return $ziel
}

try {
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Gebraucht wird ein Windows mit 64 Bit.' }
  if (-not (Test-Path -LiteralPath $curl) -or -not (Test-Path -LiteralPath $tar)) { throw 'Gebraucht wird Windows 10 (ab Version 1803) oder Windows 11.' }
  New-Item -ItemType Directory -Path $programme -Force | Out-Null
  $nodeOrdner = Hole $node
  $pgBin = Join-Path (Hole $postgres) 'bin'
  $nodeExe = Join-Path $nodeOrdner 'node.exe'

  # PostgreSQL braucht eine Laufzeit von Microsoft, die auf fast jedem Rechner schon da ist.
  & (Join-Path $pgBin 'postgres.exe') --version | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL startet nicht. Meist fehlt die Visual-C++-Laufzeit von Microsoft. Bitte einmal installieren und danach noch einmal starten:`nhttps://aka.ms/vs/17/release/vc_redist.x64.exe"
  }

  $env:PATH = "$pgBin;$nodeOrdner;$env:PATH"
  $env:DATEN = Join-Path $ablage 'daten'
  Set-Location -LiteralPath $wurzel

  # Pakete nur neu holen, wenn sich die Liste geändert hat. npm vergleicht jedes mit der Prüfsumme in package-lock.json.
  $merker = Join-Path $wurzel 'node_modules\.stand'
  $stand = (Get-FileHash -LiteralPath (Join-Path $wurzel 'package-lock.json') -Algorithm SHA256).Hash
  if (-not (Test-Path -LiteralPath $merker) -or (Get-Content -LiteralPath $merker -TotalCount 1) -ne $stand) {
    Write-Host 'Die Pakete der Webapp werden geladen.'
    & $nodeExe (Join-Path $nodeOrdner 'node_modules\npm\bin\npm-cli.js') ci --no-fund --no-audit
    if ($LASTEXITCODE -ne 0) { throw 'Die Pakete ließen sich nicht laden. Bitte die Internetverbindung prüfen und noch einmal starten.' }
    Set-Content -LiteralPath $merker -Value $stand -Encoding ASCII
  }

  if ($Programm -eq 'start') { Write-Host 'Die Webapp startet.' }
  $oeffnen = if ($env:CI -or $Programm -ne 'start') { @() } else { @('--oeffnen') }
  & $nodeExe (Join-Path $wurzel "webapp\$Programm.ts") @oeffnen
  exit $LASTEXITCODE
} catch {
  Write-Host ''
  Write-Host "Nicht gestartet. $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
