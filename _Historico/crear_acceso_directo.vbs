Dim ws, desktop, appDir, icoPath, lnkDesktop, lnkFolder, sc

Set ws = CreateObject("WScript.Shell")
desktop = ws.SpecialFolders("Desktop")
appDir = "C:\APLICACIONES\HOSPITAL CAYETANO\SISTEMA V2.0"
icoPath = appDir & "\Centro_Toxicologico_HNCH.ico"

' 1. Acceso directo en el Escritorio
lnkDesktop = desktop & "\SISTEMA TOXICOVIGILANCIA V2.0.lnk"
Set sc = ws.CreateShortcut(lnkDesktop)
sc.TargetPath = "wscript.exe"
sc.Arguments = "//nologo """ & appDir & "\INICIAR_SISTEMA_V2.vbs"""
sc.WorkingDirectory = appDir
sc.IconLocation = icoPath & ",0"
sc.Description = "Sistema de Toxicovigilancia V2.0 - CIAT HNCH"
sc.Save

' 2. Acceso directo dentro de la misma carpeta
lnkFolder = appDir & "\SISTEMA TOXICOVIGILANCIA V2.0.lnk"
Set sc = ws.CreateShortcut(lnkFolder)
sc.TargetPath = "wscript.exe"
sc.Arguments = "//nologo """ & appDir & "\INICIAR_SISTEMA_V2.vbs"""
sc.WorkingDirectory = appDir
sc.IconLocation = icoPath & ",0"
sc.Description = "Sistema de Toxicovigilancia V2.0 - CIAT HNCH"
sc.Save
