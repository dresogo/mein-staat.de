@echo off
rem Holt unter Windows per Doppelklick eine Sicherung zurueck. Die Arbeit macht betrieb\windows.ps1.
rem In dieser Datei nur ASCII verwenden, sonst zeigt Windows falsche Zeichen.
chcp 65001 >nul
title mein-staat.de
if not exist "%~dp0betrieb\windows.ps1" (
  echo Bitte zuerst die ZIP-Datei entpacken: Rechtsklick, "Alle extrahieren".
  echo Danach diese Datei im entpackten Ordner noch einmal doppelklicken.
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0betrieb\windows.ps1" -Programm wiederherstellen
set ERGEBNIS=%ERRORLEVEL%
if not defined CI pause
exit /b %ERGEBNIS%
