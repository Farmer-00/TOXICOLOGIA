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

# Asegurar carpetas locales de respaldo y PDFs de los 4 módulos
$SubcarpetasOficiales = @(
    "Respaldo_Local",
    "Interconsulta\Generacion PDF Interconsulta",
    "Teleinterconsulta\Generacion PDF Teleinterconsulta",
    "Consultorio Externo\Generacion PDF Consultorio Externo",
    "Nota Evolución\Generacion PDF Nota Evolucion"
)
foreach ($sub in $SubcarpetasOficiales) {
    $full = Join-Path $BaseDir $sub
    if (-not (Test-Path $full)) {
        New-Item -ItemType Directory -Path $full -Force | Out-Null
    }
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
    # Evitar path traversal
    $clean = $clean -replace "\.\.", ""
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
                $saveObj = @{
                    tipo = "HNCH_TOX_RESPALDO_LOCAL_AUTO"
                    version = $payload.version
                    reason = $payload.reason
                    saved_at = (Get-Date).ToUniversalTime().ToString("o")
                    count = @($payload.records).Count
                    records = $payload.records
                    metadata = $payload.metadata
                }
                $jsonOut = $saveObj | ConvertTo-Json -Depth 16
                [System.IO.File]::WriteAllText($tmpFile, $jsonOut, [System.Text.Encoding]::UTF8)
                Move-Item -Path $tmpFile -Destination $BackupFile -Force
                Send-JsonResponse $Res @{
                    ok = $true
                    path = $BackupFile
                    count = @($payload.records).Count
                }
            }

            "/backupread" {
                if (-not (Test-Path $BackupFile)) {
                    Send-JsonResponse $Res @{ ok = $false; error = "No existe respaldo físico en disco aún" }
                } else {
                    $bObj = Get-Content -Path $BackupFile -Raw -Encoding UTF8 | ConvertFrom-Json
                    Send-JsonResponse $Res @{
                        ok = $true
                        records = @($bObj.records)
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
                $argsList = @(
                    "--headless=new",
                    "--disable-gpu",
                    "--no-sandbox",
                    "--no-pdf-header-footer",
                    "--print-to-pdf=""$destPdf""",
                    """$fileUri"""
                )
                $proc = Start-Process -FilePath $BrowserExe -ArgumentList $argsList -WindowStyle Hidden -PassThru -Wait
                if (-not (Test-Path $destPdf)) {
                    # Fallback a --headless clásico para versiones anteriores de Edge/Chrome
                    $argsLegacy = @(
                        "--headless",
                        "--disable-gpu",
                        "--no-pdf-header-footer",
                        "--print-to-pdf=""$destPdf""",
                        """$fileUri"""
                    )
                    Start-Process -FilePath $BrowserExe -ArgumentList $argsLegacy -WindowStyle Hidden -PassThru -Wait | Out-Null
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

            "/deletepdf" {
                $eliminados = @()
                $fname = [string]$payload.filename
                if (-not [string]::IsNullOrWhiteSpace($fname)) {
                    $safeName = $fname -replace '[\\/:*?"<>|]', '_'
                    $targetDir = Resolve-SafeSubfolder $payload.subcarpeta
                    $fullPath = Join-Path $targetDir $safeName
                    if (Test-Path $fullPath) {
                        Remove-Item $fullPath -Force
                        $eliminados += $safeName
                    }
                }
                Send-JsonResponse $Res @{ ok = $true; eliminados = $eliminados }
            }

            "/scanpdfs" {
                $lista = @()
                $mapa = @(
                    @{ rel = "Interconsulta\Generacion PDF Interconsulta"; mod = "INTERCONSULTA" },
                    @{ rel = "Teleinterconsulta\Generacion PDF Teleinterconsulta"; mod = "TELEINTERCONSULTA" },
                    @{ rel = "Consultorio Externo\Generacion PDF Consultorio Externo"; mod = "CONSULTORIO_EXTERNO" },
                    @{ rel = "Nota Evolución\Generacion PDF Nota Evolucion"; mod = "NOTA_EVOLUCION" }
                )
                foreach ($m in $mapa) {
                    $dir = Join-Path $BaseDir $m.rel
                    if (Test-Path $dir) {
                        Get-ChildItem -Path $dir -Filter "*.pdf" -File | ForEach-Object {
                            $lista += @{
                                filename = $_.Name
                                path = $_.FullName
                                subcarpeta = ($m.rel -replace "\\", "/")
                                modalidad = $m.mod
                                modified = $_.LastWriteTimeUtc.ToString("o")
                            }
                        }
                    }
                }
                Send-JsonResponse $Res @{ ok = $true; files = $lista }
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
