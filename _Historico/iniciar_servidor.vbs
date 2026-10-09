Dim shell, fso, scriptDir, psScript
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psScript = fso.BuildPath(scriptDir, "SERVIDOR_LOCAL_V2.ps1")

If fso.FileExists(psScript) Then
    shell.CurrentDirectory = scriptDir
    shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psScript & """", 0, False
End If
