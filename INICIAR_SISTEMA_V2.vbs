Option Explicit
Dim shell, fso, appDir, browserPath, fileUrl, psScript

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

appDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(appDir, "_Historico\SERVIDOR_LOCAL_V2.ps1")

' 1. Iniciar microservicio local en segundo plano (0 = totalmente oculto, sin ventana negra)
If fso.FileExists(psScript) Then
    shell.CurrentDirectory = fso.GetParentFolderName(psScript)
    shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psScript & """", 0, False
End If

' Pequeña pausa silenciosa de 1 segundo para asegurar inicialización de sockets
WScript.Sleep 1000

' 2. Localizar navegador Chromium (Google Chrome como prioridad por ser el navegador activo del usuario, o Microsoft Edge)
browserPath = ""
If fso.FileExists(shell.ExpandEnvironmentStrings("%ProgramFiles%\Google\Chrome\Application\chrome.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%ProgramFiles%\Google\Chrome\Application\chrome.exe")
ElseIf fso.FileExists(shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe")
ElseIf fso.FileExists(shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe")
ElseIf fso.FileExists(shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe")
ElseIf fso.FileExists(shell.ExpandEnvironmentStrings("%ProgramFiles%\Microsoft\Edge\Application\msedge.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%ProgramFiles%\Microsoft\Edge\Application\msedge.exe")
ElseIf fso.FileExists(shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe")) Then
    browserPath = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe")
End If

' 3. Construir URL absoluta a index.html
fileUrl = "file:///" & Replace(fso.BuildPath(appDir, "index.html"), "\", "/")

' 4. Abrir la interfaz en modo aplicación nativa usando el mismo navegador donde el usuario tiene su base de datos
If browserPath <> "" Then
    shell.Run """" & browserPath & """ --app=""" & fileUrl & """", 1, False
Else
    shell.Run """" & fileUrl & """", 1, False
End If
