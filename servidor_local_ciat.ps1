# ==============================================================================
# MICROSERVICIO LOCAL NATIVO CIAT - HNCH (PUERTO 8765)
# 100% Windows PowerShell nativo + Edge/Chrome Headless (CERO instalaciones)
# - Guarda automáticamente Base_Toxicovigilancia_LATEST.json en carpeta local
# - Genera y guarda PDFs A4 automáticamente en las 4 subcarpetas del sistema
# - Compatible con GitHub Pages HTTPS (CORS + Private Network Access) y local
# ==============================================================================

$ErrorActionPreference = "SilentlyContinue"
$Port = 8765
$TokenEsperado = "HNCH_TOX_V33_LOCAL_ARCHIVE_8F3D2A"
$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackupDir = Join-Path $BaseDir "Respaldo_Local"
$BackupFile = Join-Path $BackupDir "Base_Toxicovigilancia_LATEST.json"

$NotaEvoFolder = "Nota Evoluci$([char]0x00F3)n"
$GeneracionTilde = "Generaci$([char]0x00F3)n"
$EvolucionTilde = "Evoluci$([char]0x00F3)n"
# Asegurar carpetas locales de respaldo y PDFs de los 4 modulos (100% ASCII-safe para PowerShell 5.1)
$SubcarpetasOficiales = @(
    "Respaldo_Local",
    "Interconsulta\Generacion PDF Interconsulta",
    "Teleinterconsulta\Generacion PDF Teleinterconsulta",
    "Consultorio Externo\Generacion PDF Consultorio Externo",
    "$NotaEvoFolder\Generacion PDF Nota Evolucion"
)
foreach ($sub in $SubcarpetasOficiales) {
    $full = Join-Path $BaseDir $sub
    if (-not (Test-Path $full)) {
        New-Item -ItemType Directory -Path $full -Force | Out-Null
    }
}

function Get-AllModuleRoots {
    return @(
        @{ rel = "Interconsulta"; mod = "INTERCONSULTA" },
        @{ rel = "Teleinterconsulta"; mod = "TELEINTERCONSULTA" },
        @{ rel = "Consultorio Externo"; mod = "CONSULTORIO_EXTERNO" },
        @{ rel = "$NotaEvoFolder"; mod = "NOTA_EVOLUCION" }
    )
}

function Get-RelativeSubfolder($FullFilePath) {
    try {
        $dirPath = Split-Path -Parent $FullFilePath
        $baseClean = $BaseDir.TrimEnd('\', '/')
        if ($dirPath.StartsWith($baseClean, [System.StringComparison]::OrdinalIgnoreCase)) {
            $rel = $dirPath.Substring($baseClean.Length).TrimStart('\', '/')
            return ($rel -replace "\\", "/")
        }
    } catch {}
    return ""
}

function Find-ExistingPdfPath($Filename, $SubcarpetaHint) {
    if ([string]::IsNullOrWhiteSpace($Filename)) { return $null }
    $safeName = [System.IO.Path]::GetFileName([string]$Filename)
    if ([string]::IsNullOrWhiteSpace($safeName)) { return $null }

    # 1. Buscar primero en la subcarpeta sugerida (si existe)
    if (-not [string]::IsNullOrWhiteSpace($SubcarpetaHint)) {
        $hintClean = ([string]$SubcarpetaHint) -replace "/", "\"
        $hintClean = $hintClean.Trim("\") -replace "\.\.", ""
        $hintDir = Join-Path $BaseDir $hintClean
        $cand = Join-Path $hintDir $safeName
        if (Test-Path -LiteralPath $cand -PathType Leaf) { return $cand }
    }

    # 2. Buscar recursivamente en los 4 modulos (soporta carpetas con/sin tilde y subcarpetas por mes/anio)
    foreach ($entry in (Get-AllModuleRoots)) {
        $dir = Join-Path $BaseDir $entry.rel
        if (Test-Path -LiteralPath $dir) {
            $found = Get-ChildItem -LiteralPath $dir -Filter "*.pdf" -File -Recurse -ErrorAction SilentlyContinue |
                Where-Object { $_.Name -ieq $safeName } |
                Select-Object -First 1
            if ($null -ne $found) { return $found.FullName }
        }
    }
    return $null
}

function Find-HeadlessBrowser {
    $candidatos = @(
        "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    )
    foreach ($c in $candidatos) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

function Send-JsonResponse($Response, $Obj, $StatusCode = 200) {
    $Response.StatusCode = $StatusCode
    $Response.Headers.Add("Access-Control-Allow-Origin", "*")
    $Response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $Response.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")
    $Response.Headers.Add("Access-Control-Allow-Private-Network", "true")
    $Response.ContentType = "application/json; charset=utf-8"
    $json = $Obj | ConvertTo-Json -Depth 12 -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $Response.ContentLength64 = $bytes.Length
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

function Resolve-SafeSubfolder($FolderRel) {
    $clean = [string]$FolderRel
    $clean = $clean -replace "\\", "/"
    $clean = $clean.Trim("/")
    if ([string]::IsNullOrWhiteSpace($clean)) { return (Join-Path $BaseDir "Interconsulta\Generacion PDF Interconsulta") }
    # Evitar path traversal y normalizar carpeta Nota Evolucion con tilde segura
    $clean = $clean -replace "\.\.", ""
    if ($clean -match "^Nota Evoluci") {
        $clean = "$NotaEvoFolder/Generacion PDF Nota Evolucion"
    }
    $winRel = $clean -replace "/", "\"
    $dest = Join-Path $BaseDir $winRel
    if (-not (Test-Path $dest)) {
        New-Item -ItemType Directory -Path $dest -Force | Out-Null
    }
    return $dest
}

function Wrap-HtmlForPdf($RawHtml) {
    $html = [string]$RawHtml
    # Resolver rutas relativas de Logo_CIAT_HNCH.png hacia el archivo local real
    $logoPath = Join-Path $BaseDir "Logo_CIAT_HNCH.png"
    if (Test-Path $logoPath) {
        $logoUri = ([System.Uri]$logoPath).AbsoluteUri
        $html = $html -replace 'src=["'']\.\./Logo_CIAT_HNCH\.png["'']', "src=""$logoUri"""
        $html = $html -replace 'src=["'']Logo_CIAT_HNCH\.png["'']', "src=""$logoUri"""
    }
    if ($html -match "<html") {
        return $html
    }
    return @"
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #0f172a; margin: 0; padding: 0; background: #fff; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: top; }
</style>
</head>
<body>
$html
</body>
</html>
"@
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://127.0.0.1:$Port/")

try {
    $Listener.Start()
} catch {
    # Si el puerto ya está ocupado por otra instancia activa, salir silenciosamente
    exit 0
}

$BrowserExe = Find-HeadlessBrowser

while ($Listener.IsListening) {
    try {
        $Context = $Listener.GetContext()
        $Req = $Context.Request
        $Res = $Context.Response
        $Path = $Req.Url.AbsolutePath.ToLowerInvariant().TrimEnd("/")

        # Preflight CORS + Private Network Access (Chrome/Edge desde HTTPS -> 127.0.0.1)
        if ($Req.HttpMethod -eq "OPTIONS") {
            $Res.StatusCode = 204
            $Res.Headers.Add("Access-Control-Allow-Origin", "*")
            $Res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            $Res.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")
            $Res.Headers.Add("Access-Control-Allow-Private-Network", "true")
            $Res.OutputStream.Close()
            continue
        }

        if ($Path -eq "/health" -or $Path -eq "") {
            Send-JsonResponse $Res @{
                ok = $true
                service = "CIAT_HNCH_LOCAL_PS1"
                folder = $BaseDir
                browser = ($null -ne $BrowserExe)
            }
            continue
        }

        # Leer cuerpo JSON
        $reader = New-Object System.IO.StreamReader($Req.InputStream, [System.Text.Encoding]::UTF8)
        $bodyText = $reader.ReadToEnd()
        $reader.Close()
        $payload = $null
        if (-not [string]::IsNullOrWhiteSpace($bodyText)) {
            try { $payload = $bodyText | ConvertFrom-Json } catch { $payload = $null }
        }

        if ($null -eq $payload -or $payload.token -ne $TokenEsperado) {
            Send-JsonResponse $Res @{ ok = $false; error = "Token inválido" } 403
            continue
        }

        switch ($Path) {
            "/backupstatus" {
                $exists = Test-Path $BackupFile
                $count = 0
                $valid = $false
                $modified = $null
                if ($exists) {
                    $fi = Get-Item $BackupFile
                    $modified = $fi.LastWriteTimeUtc.ToString("o")
                    try {
                        $bObj = Get-Content -Path $BackupFile -Raw -Encoding UTF8 | ConvertFrom-Json
                        if ($bObj.records) {
                            $count = @($bObj.records).Count
                            $valid = $true
                        }
                    } catch { $valid = $false }
                }
                Send-JsonResponse $Res @{
                    ok = $true
                    exists = $exists
                    valid = $valid
                    count = $count
                    modified = $modified
                    path = $BackupFile
                }
            }

            "/backupdb" {
                if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null }
                $tmpFile = "$BackupFile.tmp"
                $recsArray = @()
                if ($null -ne $payload.records) { $recsArray = @($payload.records) }
                $saveObj = @{
                    tipo = "HNCH_TOX_RESPALDO_LOCAL_AUTO"
                    version = $payload.version
                    reason = $payload.reason
                    saved_at = (Get-Date).ToUniversalTime().ToString("o")
                    count = $recsArray.Count
                    correlativos = $payload.correlativos
                    correlativos_config = $payload.correlativos_config
                    records = [object[]]$recsArray
                    metadata = $payload.metadata
                }
                $jsonOut = $saveObj | ConvertTo-Json -Depth 16
                [System.IO.File]::WriteAllText($tmpFile, $jsonOut, [System.Text.Encoding]::UTF8)
                Move-Item -Path $tmpFile -Destination $BackupFile -Force
                Send-JsonResponse $Res @{
                    ok = $true
                    path = $BackupFile
                    count = $recsArray.Count
                }
            }

            "/backupread" {
                if (-not (Test-Path $BackupFile)) {
                    Send-JsonResponse $Res @{ ok = $false; error = "No existe respaldo fisico en disco aun" }
                } else {
                    $bObj = Get-Content -Path $BackupFile -Raw -Encoding UTF8 | ConvertFrom-Json
                    $recsOut = @()
                    if ($null -ne $bObj.records) { $recsOut = @($bObj.records) }
                    Send-JsonResponse $Res @{
                        ok = $true
                        records = [object[]]$recsOut
                        correlativos = $bObj.correlativos
                        correlativos_config = $bObj.correlativos_config
                        path = $BackupFile
                    }
                }
            }

            "/savepdf" {
                if (-not $BrowserExe) {
                    Send-JsonResponse $Res @{ ok = $false; error = "No se encontró Edge ni Chrome para renderizar PDF" } 500
                    break
                }
                $safeName = ([string]$payload.filename) -replace '[\\/:*?"<>|]', '_'
                if (-not $safeName.ToLower().EndsWith(".pdf")) { $safeName += ".pdf" }
                $targetDir = Resolve-SafeSubfolder $payload.folder
                $destPdf = Join-Path $targetDir $safeName

                $tempHtml = Join-Path $env:TEMP ("ciat_pdf_" + [guid]::NewGuid().ToString("N") + ".html")
                $finalHtml = Wrap-HtmlForPdf $payload.html
                [System.IO.File]::WriteAllText($tempHtml, $finalHtml, [System.Text.Encoding]::UTF8)

                $fileUri = ([System.Uri]$tempHtml).AbsoluteUri
                $argStrNew = "--headless=new --disable-gpu --no-sandbox --no-pdf-header-footer --print-to-pdf=`"$destPdf`" `"$fileUri`""
                Start-Process -FilePath $BrowserExe -ArgumentList $argStrNew -WindowStyle Hidden -PassThru -Wait | Out-Null
                if (-not (Test-Path $destPdf)) {
                    # Fallback a --headless clasico para versiones anteriores de Edge/Chrome
                    $argStrLegacy = "--headless --disable-gpu --no-pdf-header-footer --print-to-pdf=`"$destPdf`" `"$fileUri`""
                    Start-Process -FilePath $BrowserExe -ArgumentList $argStrLegacy -WindowStyle Hidden -PassThru -Wait | Out-Null
                }
                if (Test-Path $tempHtml) { Remove-Item $tempHtml -Force }

                if (Test-Path $destPdf) {
                    if ($payload.open_after -eq $true) {
                        Start-Process $destPdf | Out-Null
                    }
                    Send-JsonResponse $Res @{
                        ok = $true
                        path = $destPdf
                        filename = $safeName
                        folder = $targetDir
                    }
                } else {
                    Send-JsonResponse $Res @{ ok = $false; error = "No se pudo generar el archivo PDF en disco" } 500
                }
            }

            "/openpdf" {
                $fname = [string]$payload.filename
                $subHint = [string]$payload.subcarpeta
                $foundPath = Find-ExistingPdfPath $fname $subHint
                if ($null -ne $foundPath -and (Test-Path $foundPath -PathType Leaf)) {
                    Start-Process $foundPath | Out-Null
                    Send-JsonResponse $Res @{
                        ok = $true
                        opened = $true
                        path = $foundPath
                        filename = [System.IO.Path]::GetFileName($foundPath)
                    }
                } else {
                    Send-JsonResponse $Res @{
                        ok = $false
                        error = "No se encontro el archivo PDF fisico en las carpetas del sistema"
                    } 404
                }
            }

            "/deletepdf" {
                $eliminados = @()
                $fname = [string]$payload.filename
                if (-not [string]::IsNullOrWhiteSpace($fname)) {
                    $foundPath = Find-ExistingPdfPath $fname ([string]$payload.subcarpeta)
                    if ($null -ne $foundPath -and (Test-Path $foundPath -PathType Leaf)) {
                        Remove-Item $foundPath -Force
                        $eliminados += [System.IO.Path]::GetFileName($foundPath)
                    }
                }
                Send-JsonResponse $Res @{ ok = $true; eliminados = $eliminados }
            }

            "/scanpdfs" {
                $lista = New-Object System.Collections.ArrayList
                $vistos = @{}
                $mapa = Get-AllModuleRoots
                foreach ($m in $mapa) {
                    $dir = Join-Path $BaseDir $m.rel
                    if (Test-Path -LiteralPath $dir) {
                        Get-ChildItem -LiteralPath $dir -Filter "*.pdf" -File -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
                            $subRel = Get-RelativeSubfolder $_.FullName
                            $keyUnique = ($m.mod + "|" + $_.Name.ToLowerInvariant())
                            if (-not $vistos.ContainsKey($keyUnique)) {
                                $vistos[$keyUnique] = $true
                                [void]$lista.Add(@{
                                    filename = $_.Name
                                    path = $_.FullName
                                    subcarpeta = $subRel
                                    modalidad = $m.mod
                                    size = $_.Length
                                    modified = $_.LastWriteTimeUtc.ToString("o")
                                })
                            }
                        }
                    }
                }
                $arrOut = @($lista.ToArray())
                # En PowerShell 5.1 ConvertTo-Json puede colapsar arrays de 1 elemento en ciertas expresiones; forzar JSON de array seguro
                $filesJson = if ($arrOut.Count -eq 0) { "[]" } elseif ($arrOut.Count -eq 1) { "[" + ($arrOut[0] | ConvertTo-Json -Depth 8 -Compress) + "]" } else { ($arrOut | ConvertTo-Json -Depth 8 -Compress) }
                $rawJson = '{"ok":true,"count":' + $arrOut.Count + ',"files":' + $filesJson + '}'
                $Res.StatusCode = 200
                $Res.Headers.Add("Access-Control-Allow-Origin", "*")
                $Res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                $Res.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")
                $Res.Headers.Add("Access-Control-Allow-Private-Network", "true")
                $Res.ContentType = "application/json; charset=utf-8"
                $bytes = [System.Text.Encoding]::UTF8.GetBytes($rawJson)
                $Res.ContentLength64 = $bytes.Length
                $Res.OutputStream.Write($bytes, 0, $bytes.Length)
                $Res.OutputStream.Close()
            }

            "/reconcile" {
                Send-JsonResponse $Res @{ ok = $true; eliminados = @() }
            }

            default {
                Send-JsonResponse $Res @{ ok = $false; error = "Ruta no encontrada: $Path" } 404
            }
        }
    } catch {
        # Mantener vivo el servidor ante errores puntuales de conexión
    }
}
