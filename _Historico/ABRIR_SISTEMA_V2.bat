@echo off
title Centro Toxicologico HNCH - Toxicovigilancia V2.0
setlocal enabledelayedexpansion
cd /d "%~dp0"
set "APPDIR=%~dp0"

echo [1/2] Verificando servicio local de PDF y respaldos...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/health' -TimeoutSec 1; if ($r.ok) { exit 0 } else { exit 1 } } catch { exit 1 }"
if !errorlevel! NEQ 0 (
    echo Iniciando servicio local en segundo plano...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ""%APPDIR%SERVIDOR_LOCAL_V2.ps1""'"
    timeout /t 2 /nobreak >nul
)

echo [2/2] Abriendo Sistema de Toxicovigilancia V2.0...
set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined EDGE if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

set "FILE_URL=file:///%APPDIR%index.html"
set "FILE_URL=!FILE_URL:\=/!"

if defined EDGE (
    start "" "%EDGE%" --app="!FILE_URL!"
) else (
    start "" "index.html"
)
exit