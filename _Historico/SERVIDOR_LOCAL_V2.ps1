$ErrorActionPreference = "Stop"
$Port = 8765
$Token = "HNCH_TOX_V33_LOCAL_ARCHIVE_8F3D2A"
$AppDir = Join-Path $env:LOCALAPPDATA "HNCH_Toxicovigilancia_Operativa"
$TempDir = Join-Path $AppDir "TempPrint"
$ProfileDir = Join-Path $AppDir "EdgeHeadlessProfile"
$BackupDir = Join-Path $AppDir "Backups"
$DailyBackupDir = Join-Path $BackupDir "Diario"
$PreUpdateDir = Join-Path $BackupDir "Antes_Actualizacion"
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
New-Item -ItemType Directory -Force -Path $ProfileDir | Out-Null
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
New-Item -ItemType Directory -Force -Path $DailyBackupDir | Out-Null
New-Item -ItemType Directory -Force -Path $PreUpdateDir | Out-Null

function Get-DesktopPath {
    return [Environment]::GetFolderPath([Environment+SpecialFolder]::Desktop)
}

function Get-EdgePath {
    $candidates = @(
        (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe"),
        (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
        (Join-Path $env:LOCALAPPDATA "Microsoft\Edge\Application\msedge.exe")
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) { return $candidate }
    }
    return $null
}

function Read-HttpRequest([System.Net.Sockets.NetworkStream]$Stream) {
    $buffer = New-Object byte[] 4096
    $ms = New-Object System.IO.MemoryStream
    $headerEndPos = -1
    $delimeterLen = 4

    while ($headerEndPos -lt 0) {
        $read = 0
        try {
            $read = $Stream.Read($buffer, 0, $buffer.Length)
        } catch {
            break
        }
        if ($read -le 0) { break }
        $ms.Write($buffer, 0, $read)
        $rawBytes = $ms.ToArray()

        for ($i = 0; $i -le $rawBytes.Length - 4; $i++) {
            if ($rawBytes[$i] -eq 13 -and $rawBytes[$i+1] -eq 10 -and $rawBytes[$i+2] -eq 13 -and $rawBytes[$i+3] -eq 10) {
                $headerEndPos = $i
                $delimeterLen = 4
                break
            }
        }
        if ($headerEndPos -lt 0) {
            for ($i = 0; $i -le $rawBytes.Length - 2; $i++) {
                if ($rawBytes[$i] -eq 10 -and $rawBytes[$i+1] -eq 10) {
                    $headerEndPos = $i
                    $delimeterLen = 2
                    break
                }
            }
        }
    }

    if ($headerEndPos -lt 0) {
        return [pscustomobject]@{ Method=""; Path=""; Headers=@{}; Body="" }
    }

    $allBytes = $ms.ToArray()
    $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEndPos)
    $lines = $headerText -split "`r`n|\n"
    $requestLine = $lines[0] -split " "
    $method = $requestLine[0]
    $path = if ($requestLine.Count -gt 1) { $requestLine[1] } else { "" }

    $headers = @{}
    foreach ($line in $lines[1..($lines.Count-1)]) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        $idx = $line.IndexOf(":")
        if ($idx -gt 0) {
            $headers[$line.Substring(0,$idx).Trim().ToLowerInvariant()] = $line.Substring($idx+1).Trim()
        }
    }

    $contentLength = 0
    if ($headers.ContainsKey("content-length")) {
        [int]::TryParse($headers["content-length"], [ref]$contentLength) | Out-Null
    }

    if ($headers.ContainsKey("expect") -and $headers["expect"].ToLowerInvariant().Contains("100-continue")) {
        try {
            $continueHeader = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 100 Continue`r`n`r`n")
            $Stream.Write($continueHeader, 0, $continueHeader.Length)
            $Stream.Flush()
        } catch {}
    }

    $bodyOffsetInInitial = $headerEndPos + $delimeterLen
    $bodyBytesAlreadyRead = $allBytes.Length - $bodyOffsetInInitial
    $bodyStream = New-Object System.IO.MemoryStream
    if ($bodyBytesAlreadyRead -gt 0) {
        $bodyStream.Write($allBytes, $bodyOffsetInInitial, [Math]::Min($bodyBytesAlreadyRead, $contentLength))
    }

    while ($bodyStream.Length -lt $contentLength) {
        $needed = $contentLength - $bodyStream.Length
        $toRead = [Math]::Min($buffer.Length, $needed)
        $read = 0
        try {
            $read = $Stream.Read($buffer, 0, $toRead)
        } catch {
            break
        }
        if ($read -le 0) { break }
        $bodyStream.Write($buffer, 0, $read)
    }

    $body = [System.Text.Encoding]::UTF8.GetString($bodyStream.ToArray())
    return [pscustomobject]@{ Method=$method; Path=$path; Headers=$headers; Body=$body }
}

function Send-Response([System.Net.Sockets.NetworkStream]$Stream, [int]$Status, [string]$Json) {
    $statusText = if ($Status -eq 200) { "OK" } elseif ($Status -eq 204) { "No Content" } elseif ($Status -eq 400) { "Bad Request" } elseif ($Status -eq 403) { "Forbidden" } else { "Internal Server Error" }
    $bodyBytes = [Text.Encoding]::UTF8.GetBytes($Json)
    $headers = "HTTP/1.1 $Status $statusText`r`n" +
               "Content-Type: application/json; charset=utf-8`r`n" +
               "Access-Control-Allow-Origin: *`r`n" +
               "Access-Control-Allow-Methods: GET, POST, OPTIONS`r`n" +
               "Access-Control-Allow-Headers: Content-Type`r`n" +
               "Access-Control-Allow-Private-Network: true`r`n" +
               "Cache-Control: no-store`r`n" +
               "Connection: close`r`n" +
               "Content-Length: $($bodyBytes.Length)`r`n`r`n"
    $headerBytes = [Text.Encoding]::ASCII.GetBytes($headers)
    $Stream.Write($headerBytes,0,$headerBytes.Length)
    if ($bodyBytes.Length -gt 0) { $Stream.Write($bodyBytes,0,$bodyBytes.Length) }
    $Stream.Flush()
}


function Write-JsonAtomic([string]$Path,[string]$Content) {
    $dir = Split-Path -Parent $Path
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $tmp = $Path + ".tmp_" + [guid]::NewGuid().ToString("N")
    [IO.File]::WriteAllText($tmp,$Content,[Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $tmp -Destination $Path -Force
}

function Get-BackupStatus {
    $latest = Join-Path $BackupDir "Base_Toxicovigilancia_LATEST.json"
    if (-not (Test-Path $latest)) {
        return @{ok=$true;exists=$false;valid=$false;count=0;path=$latest;modified="";size=0}
    }
    try {
        $raw = [IO.File]::ReadAllText($latest,[Text.Encoding]::UTF8)
        $obj = $raw | ConvertFrom-Json
        $recordCount = @($obj.records).Count
        $declared = [int]$obj.count
        $valid = ($recordCount -eq $declared)
        $item = Get-Item $latest
        return @{
            ok=$true
            exists=$true
            valid=$valid
            count=$declared
            actual_count=$recordCount
            path=$latest
            modified=$item.LastWriteTime.ToString("o")
            size=$item.Length
            version=[string]$obj.version
        }
    } catch {
        return @{ok=$true;exists=$true;valid=$false;count=0;path=$latest;modified="";size=0;error=$_.Exception.Message}
    }
}

# Si el puerto ya está ocupado y respondiendo, salir.
try {
    $probe = [System.Net.WebRequest]::Create("http://127.0.0.1:$Port/health")
    $probe.Timeout = 400
    $probeResp = $probe.GetResponse()
    $probeResp.Close()
    exit 0
} catch {}

$listener = [System.Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Port)
$listener.Server.SetSocketOption([System.Net.Sockets.SocketOptionLevel]::Socket, [System.Net.Sockets.SocketOptionName]::ReuseAddress, $true)
$listener.Start()

while ($true) {
    $client = $null
    try {
        $client = $listener.AcceptTcpClient()
        $stream = $client.GetStream()
        $request = Read-HttpRequest $stream

        if ([string]::IsNullOrWhiteSpace($request.Method)) {
            continue
        }

        if ($request.Method -eq "OPTIONS") {
            Send-Response $stream 204 "{}"
            continue
        }

        if ($request.Method -eq "GET" -and $request.Path -eq "/health") {
            $desktop = Get-DesktopPath
            $folder = Join-Path $desktop "ATENCIONES DE TOXICOLOGIA"
            New-Item -ItemType Directory -Force -Path $folder | Out-Null
            $json = @{ok=$true; folder=$folder} | ConvertTo-Json -Compress
            Send-Response $stream 200 $json
            continue
        }


        if ($request.Method -eq "POST" -and $request.Path -eq "/backupdb") {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }

            $records = @($payload.records)
            $declaredCount = [int]$payload.count
            if ($records.Count -ne $declaredCount) {
                Send-Response $stream 400 '{"ok":false,"error":"Conteo de registros inconsistente"}'
                continue
            }

            $backup = [ordered]@{
                backup_type = "HNCH_TOX_OPERATIONAL_DB_PHYSICAL_BACKUP"
                version = [string]$payload.version
                created = (Get-Date).ToString("o")
                reason = [string]$payload.reason
                storage_key = "HNCH_TOX_OPERATIONAL_DB"
                count = $declaredCount
                metadata = $payload.metadata
                records = $records
            }
            $jsonBackup = $backup | ConvertTo-Json -Depth 100 -Compress
            $latest = Join-Path $BackupDir "Base_Toxicovigilancia_LATEST.json"
            $daily = Join-Path $DailyBackupDir ("Base_Toxicovigilancia_" + (Get-Date -Format "yyyyMMdd") + ".json")
            Write-JsonAtomic $latest $jsonBackup
            Write-JsonAtomic $daily $jsonBackup

            $status = Get-BackupStatus
            $response = @{
                ok=$true
                valid=$status.valid
                count=$status.count
                path=$status.path
                modified=$status.modified
                size=$status.size
                version=$status.version
            } | ConvertTo-Json -Compress
            Send-Response $stream 200 $response
            continue
        }

        if ($request.Method -eq "POST" -and $request.Path -eq "/backupstatus") {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }
            $status = Get-BackupStatus | ConvertTo-Json -Compress
            Send-Response $stream 200 $status
            continue
        }


        if ($request.Method -eq "POST" -and $request.Path -eq "/backupread") {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }
            $latest = Join-Path $BackupDir "Base_Toxicovigilancia_LATEST.json"
            if (-not (Test-Path $latest)) {
                Send-Response $stream 400 '{"ok":false,"error":"No existe respaldo físico"}'
                continue
            }
            try {
                $raw = [IO.File]::ReadAllText($latest,[Text.Encoding]::UTF8)
                $obj = $raw | ConvertFrom-Json
                $actual = @($obj.records).Count
                $declared = [int]$obj.count
                if ($actual -ne $declared) {
                    Send-Response $stream 400 '{"ok":false,"error":"Respaldo físico inconsistente"}'
                    continue
                }
                $result = @{
                    ok=$true
                    count=$declared
                    records=$obj.records
                    version=[string]$obj.version
                    path=$latest
                } | ConvertTo-Json -Depth 100 -Compress
                Send-Response $stream 200 $result
            } catch {
                Send-Response $stream 500 ('{"ok":false,"error":"' + ($_.Exception.Message -replace '"','\"') + '"}')
            }
            continue
        }

        if ($request.Method -eq "POST" -and $request.Path -eq "/savepdf") {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }
            if ([string]::IsNullOrWhiteSpace([string]$payload.html)) {
                Send-Response $stream 400 '{"ok":false,"error":"Documento vacío"}'
                continue
            }

            $desktop = Get-DesktopPath
            $archiveDir = Join-Path $desktop "ATENCIONES DE TOXICOLOGIA"
            New-Item -ItemType Directory -Force -Path $archiveDir | Out-Null

            $invalid = [IO.Path]::GetInvalidFileNameChars()
            $fileName = [string]$payload.filename
            foreach ($char in $invalid) { $fileName = $fileName.Replace([string]$char,"-") }
            if (-not $fileName.ToLowerInvariant().EndsWith(".pdf")) { $fileName += ".pdf" }
            if ($fileName.Length -gt 180) { $fileName = $fileName.Substring(0,176) + ".pdf" }

            # Determinar carpeta de destino en el proyecto segun subcarpeta solicitada
            $projectFolder = $null
            if ($payload.folder -and -not [string]::IsNullOrWhiteSpace([string]$payload.folder)) {
                $targetRel = [string]$payload.folder
                $candidate = Join-Path $PSScriptRoot $targetRel
                if (-not (Test-Path $candidate)) {
                    $parts = $targetRel -split "[/|\\]"
                    if ($parts.Count -ge 1) {
                        $prefix = $parts[0].Substring(0,[Math]::Min(12,$parts[0].Length))
                        $matchDir = Get-ChildItem -Path $PSScriptRoot -Directory | Where-Object { $_.Name -like ($prefix + "*") } | Select-Object -First 1
                        if ($matchDir) {
                            $subparts = $parts[1..($parts.Count-1)] -join "\"
                            $candidate = if ($subparts) { Join-Path $matchDir.FullName $subparts } else { $matchDir.FullName }
                        }
                    }
                }
                try {
                    New-Item -ItemType Directory -Force -Path $candidate | Out-Null
                    $projectFolder = $candidate
                } catch {}
            }

            $pdfTargetDir = if ($projectFolder -and (Test-Path $projectFolder)) { $projectFolder } else { $archiveDir }
            $pdfPath = Join-Path $pdfTargetDir $fileName
            $tempHtml = Join-Path $TempDir ("print_" + [guid]::NewGuid().ToString("N") + ".html")
            [IO.File]::WriteAllText($tempHtml,[string]$payload.html,[Text.UTF8Encoding]::new($false))

            $edge = Get-EdgePath
            if (-not $edge) {
                Remove-Item $tempHtml -Force -ErrorAction SilentlyContinue
                Send-Response $stream 500 '{"ok":false,"error":"Microsoft Edge no encontrado"}'
                continue
            }

            $jobProfile = Join-Path $TempDir ("edge_p_" + [guid]::NewGuid().ToString("N"))
            New-Item -ItemType Directory -Force -Path $jobProfile | Out-Null
            $edgeOut = Join-Path $TempDir ("edge_out_" + [guid]::NewGuid().ToString("N") + ".log")
            $edgeErr = Join-Path $TempDir ("edge_err_" + [guid]::NewGuid().ToString("N") + ".log")
            $argStr = "--headless --disable-gpu --no-pdf-header-footer --allow-file-access-from-files --user-data-dir=`"$jobProfile`" --print-to-pdf=`"$pdfPath`" `"$uri`""
            $proc = Start-Process -FilePath $edge -ArgumentList $argStr -WindowStyle Hidden -RedirectStandardOutput $edgeOut -RedirectStandardError $edgeErr -PassThru

            $deadline = (Get-Date).AddSeconds(15)
            while ((Get-Date) -lt $deadline -and -not (Test-Path $pdfPath)) {
                Start-Sleep -Milliseconds 100
            }
            Start-Sleep -Milliseconds 150
            if (-not $proc.HasExited) {
                try { $proc.Kill() } catch {}
            }
            Remove-Item $tempHtml -Force -ErrorAction SilentlyContinue
            Remove-Item $jobProfile -Recurse -Force -ErrorAction SilentlyContinue
            Remove-Item $edgeOut -Force -ErrorAction SilentlyContinue
            Remove-Item $edgeErr -Force -ErrorAction SilentlyContinue

            if (Test-Path $pdfPath) {
                # Copiar tambien al escritorio para respaldo unificado
                if ($pdfTargetDir -ne $archiveDir) {
                    try { Copy-Item -LiteralPath $pdfPath -Destination (Join-Path $archiveDir $fileName) -Force } catch {}
                }
                if ($payload.open_after -eq $true) {
                    try { Start-Process -FilePath $pdfPath | Out-Null } catch {}
                }
                $result = @{ok=$true; path=$pdfPath; filename=$fileName} | ConvertTo-Json -Compress
                Send-Response $stream 200 $result
            } else {
                Send-Response $stream 500 '{"ok":false,"error":"No se pudo generar el PDF"}'
            }
            continue
        }

        Send-Response $stream 400 '{"ok":false,"error":"Solicitud no reconocida"}'
    } catch {
        if ($client -and $client.Connected) {
            try {
                Send-Response $client.GetStream() 500 ('{"ok":false,"error":"' + ($_.Exception.Message -replace '"','\"') + '"}')
            } catch {}
        }
    } finally {
        if ($client) { try { $client.Close() } catch {} }
    }
}
