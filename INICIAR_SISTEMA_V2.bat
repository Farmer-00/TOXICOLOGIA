@echo off
rem Lanzador silencioso de Toxicovigilancia HNCH V2.0
rem Delega inmediatamente al script VBS para evitar ventanas negras en pantalla.
start "" wscript.exe //nologo "%~dp0INICIAR_SISTEMA_V2.vbs"
exit
