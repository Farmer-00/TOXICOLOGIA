@echo off
title Reparar Servicio Local Toxicovigilancia V2.0
cd /d "%~dp0"
echo Deteniendo instancias anteriores del servicio...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'powershell' -and $_.CommandLine -match 'SERVIDOR_(LOCAL|ARCHIVO_PDF)_V' } | Stop-Process -Force -ErrorAction SilentlyContinue"
echo Iniciando servicio local limpio...
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "Start-Process powershell.exe -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ""%~dp0SERVIDOR_LOCAL_V2.ps1""'"
timeout /t 2 /nobreak >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/health' -TimeoutSec 2; if ($r.ok) { Write-Host 'Servicio reparado y activo en:' $r.folder } } catch { Write-Host 'Aviso: el servicio tardo en responder.' }"
echo Proceso finalizado.
pause