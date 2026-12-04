@echo off
title Sistema de Toxicovigilancia CIAT - HNCH V2.0
setlocal

set "BASE_DIR=%~dp0"
set "URL_SISTEMA=https://farmer-00.github.io/TOXICOLOGIA/"

:: 1. Iniciar el microservicio local nativo (Puerto 8765) en segundo plano si aún no está activo
::    Guarda automáticamente Base_Toxicovigilancia_LATEST.json y los PDFs en las 4 subcarpetas locales
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:8765/health' -TimeoutSec 1 | Out-Null } catch { $q = [char]34; $s = Join-Path $env:BASE_DIR 'servidor_local_ciat.ps1'; $arg = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' + $q + $s + $q; Start-Process powershell -ArgumentList $arg -WindowStyle Hidden }"

:: Pequeña pausa para que el puerto 8765 quede listo
timeout /t 1 /nobreak >nul

:: 2. Abrir el sistema en modo aplicación de escritorio (ventana limpia, sin barras ni pestañas)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL_SISTEMA% --start-maximized
    goto :fin
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app=%URL_SISTEMA% --start-maximized
    goto :fin
)
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL_SISTEMA% --start-maximized
    goto :fin
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%URL_SISTEMA% --start-maximized
    goto :fin
)

:: Respaldo por si el navegador está en otra ruta
start "" "%URL_SISTEMA%"

:fin
exit
