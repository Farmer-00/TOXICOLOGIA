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

$ProjectRoot = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path (Join-Path $ProjectRoot "Compartido"))) {
    $ProjectRoot = $PSScriptRoot
}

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

[IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", "1. Verificando probe en puerto $Port...`r`n")
try {
    $probe = [System.Net.WebRequest]::Create("http://127.0.0.1:$Port/health")
    $probe.Timeout = 400
    $probeResp = $probe.GetResponse()
    $probeResp.Close()
    [IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", "2. Probe respondio: puerto ocupado. Saliendo exit 0`r`n")
    exit 0
} catch {
    [IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", ("2. Probe fallo (normal): " + $_.Exception.Message + "`r`n"))
}

[IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", "3. Creando TcpListener...`r`n")
try {
    $listener = [System.Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Port)
    $listener.Server.SetSocketOption([System.Net.Sockets.SocketOptionLevel]::Socket, [System.Net.Sockets.SocketOptionName]::ReuseAddress, $true)
    $listener.Start()
    [IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", "4. Listener.Start() completado con exito. Entrando a bucle while.`r`n")
} catch {
    [IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", ("4. ERROR en Listener.Start(): " + $_.Exception.ToString() + "`r`n"))
    exit 1
}

try {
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
                $candidate = Join-Path $ProjectRoot $targetRel
                if (-not (Test-Path $candidate)) {
                    $candidate = Join-Path $PSScriptRoot $targetRel
                }
                if (-not (Test-Path $candidate)) {
                    $parts = $targetRel -split "[/|\\]"
                    if ($parts.Count -ge 1) {
                        $prefix = $parts[0].Substring(0,[Math]::Min(12,$parts[0].Length))
                        $matchDir = Get-ChildItem -Path $ProjectRoot -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like ($prefix + "*") } | Select-Object -First 1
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
            $uri = ([System.Uri]$tempHtml).AbsoluteUri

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

        if ($request.Method -eq "POST" -and $request.Path -eq "/deletepdf") {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }

            $caseId = [string]$payload.case_id
            $dni = [string]$payload.dni
            $modalidad = [string]$payload.modalidad
            $fileNameParam = [string]$payload.filename
            $subcarpeta = [string]$payload.subcarpeta

            # Lista de identificadores de casos para búsqueda puntual
            $caseIdsList = New-Object System.Collections.Generic.List[string]
            if ($caseId -and -not [string]::IsNullOrWhiteSpace($caseId)) {
                $caseIdsList.Add($caseId.Trim())
            }
            if ($payload.case_ids) {
                foreach ($cid in @($payload.case_ids)) {
                    if ($cid -and -not [string]::IsNullOrWhiteSpace([string]$cid)) {
                        $cTrim = [string]$cid.Trim()
                        if (-not $caseIdsList.Contains($cTrim)) { $caseIdsList.Add($cTrim) }
                    }
                }
            }
            if ($payload.casos_eliminados) {
                foreach ($cid in @($payload.casos_eliminados)) {
                    if ($cid -and -not [string]::IsNullOrWhiteSpace([string]$cid)) {
                        $cTrim = [string]$cid.Trim()
                        if (-not $caseIdsList.Contains($cTrim)) { $caseIdsList.Add($cTrim) }
                    }
                }
            }

            $dniClean = if ($dni -and $dni.Trim().Length -ge 6 -and $dni.Trim() -ne "00000000") { $dni.Trim() } else { "" }
            $cleanFileName = if ($fileNameParam) { [IO.Path]::GetFileNameWithoutExtension($fileNameParam).Trim() } else { "" }

            # Carpetas de destino oficiales de los módulos y respaldo
            $targetDirs = New-Object System.Collections.Generic.List[string]

            $mod1 = Join-Path $ProjectRoot "Consultorio Externo\Generacion PDF Consultorio Externo"
            $mod2 = Join-Path $ProjectRoot "Interconsulta\Generacion PDF Interconsulta"
            $mod3 = Join-Path $ProjectRoot "Teleinterconsulta\Generacion PDF Teleinterconsulta"

            foreach ($mDir in @($mod1, $mod2, $mod3)) {
                if (Test-Path $mDir) {
                    $targetDirs.Add($mDir)
                } else {
                    $parentDir = Split-Path $mDir -Parent
                    if (Test-Path $parentDir) {
                        $match = Get-ChildItem -Path $parentDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*Generaci*PDF*" } | Select-Object -First 1
                        if ($match) { $targetDirs.Add($match.FullName) }
                    }
                }
            }

            # Subcarpeta de respaldo en Escritorio ("ATENCIONES DE TOXICOLOGIA")
            $desktop = Get-DesktopPath
            $desktopArchive = Join-Path $desktop "ATENCIONES DE TOXICOLOGIA"
            if (Test-Path $desktopArchive) {
                $targetDirs.Add($desktopArchive)
            }

            # Subcarpeta específica si fue provista
            if ($subcarpeta -and -not [string]::IsNullOrWhiteSpace($subcarpeta)) {
                $customSub = Join-Path $ProjectRoot $subcarpeta
                if (Test-Path $customSub -and -not $targetDirs.Contains($customSub)) {
                    $targetDirs.Add($customSub)
                }
            }

            $deletedFiles = New-Object System.Collections.Generic.List[string]

            # Buscar y eliminar permanentemente cualquier PDF coincidente
            foreach ($dir in $targetDirs) {
                if (-not (Test-Path $dir)) { continue }
                $pdfFiles = Get-ChildItem -Path $dir -Filter "*.pdf" -File -ErrorAction SilentlyContinue
                foreach ($f in $pdfFiles) {
                    $fName = $f.Name
                    $fBase = $f.BaseName
                    $shouldDelete = $false

                    # 1. Coincidencia por case_id
                    foreach ($cid in $caseIdsList) {
                        if ($fName.IndexOf($cid, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
                            $shouldDelete = $true
                            break
                        }
                    }

                    # 2. Coincidencia por DNI del paciente (longitud >= 6)
                    if (-not $shouldDelete -and $dniClean) {
                        if ($fName.IndexOf($dniClean, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
                            $shouldDelete = $true
                        }
                    }

                    # 3. Coincidencia por nombre de archivo
                    if (-not $shouldDelete -and $cleanFileName) {
                        if ($fBase.IndexOf($cleanFileName, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -or $fName.IndexOf($cleanFileName, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
                            $shouldDelete = $true
                        }
                    }

                    if ($shouldDelete) {
                        try {
                            Remove-Item -LiteralPath $f.FullName -Force -ErrorAction Stop
                            $deletedFiles.Add($f.FullName)
                        } catch {
                            try { Remove-Item -Path $f.FullName -Force -ErrorAction SilentlyContinue } catch {}
                            if (-not (Test-Path $f.FullName)) {
                                $deletedFiles.Add($f.FullName)
                            }
                        }
                    }
                }
            }

            $resObj = @{
                ok = $true
                eliminados = @($deletedFiles)
                deleted_count = $deletedFiles.Count
                deleted_files = @($deletedFiles)
                case_id = $caseId
                dni = $dniClean
                inspected_directories = @($targetDirs)
            }
            $jsonRes = $resObj | ConvertTo-Json -Depth 5 -Compress
            Send-Response $stream 200 $jsonRes
            continue
        }

        if ($request.Method -eq "POST" -and ($request.Path -eq "/reconcile" -or $request.Path -eq "/reconcilepdf" -or $request.Path -eq "/reconcilepdfs")) {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }

            $casosActivos = @()
            if ($payload.casos_activos) {
                $casosActivos = @($payload.casos_activos | Where-Object { $_ -and -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { [string]$_.Trim() })
            }

            $casosEliminados = @()
            if ($payload.casos_eliminados) {
                $casosEliminados = @($payload.casos_eliminados | Where-Object { $_ -and -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { [string]$_.Trim() })
            }
            if ($payload.case_ids) {
                foreach ($cid in @($payload.case_ids)) {
                    if ($cid -and -not [string]::IsNullOrWhiteSpace([string]$cid)) {
                        $cTrim = [string]$cid.Trim()
                        if (-not $casosEliminados.Contains($cTrim)) { $casosEliminados += $cTrim }
                    }
                }
            }

            # Escanear las tres carpetas oficiales
            $targetDirs = New-Object System.Collections.Generic.List[string]

            $mod1 = Join-Path $ProjectRoot "Consultorio Externo\Generacion PDF Consultorio Externo"
            $mod2 = Join-Path $ProjectRoot "Interconsulta\Generacion PDF Interconsulta"
            $mod3 = Join-Path $ProjectRoot "Teleinterconsulta\Generacion PDF Teleinterconsulta"

            foreach ($mDir in @($mod1, $mod2, $mod3)) {
                if (Test-Path $mDir) {
                    $targetDirs.Add($mDir)
                } else {
                    $parentDir = Split-Path $mDir -Parent
                    if (Test-Path $parentDir) {
                        $match = Get-ChildItem -Path $parentDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*Generaci*PDF*" } | Select-Object -First 1
                        if ($match) { $targetDirs.Add($match.FullName) }
                    }
                }
            }

            $deletedFiles = New-Object System.Collections.Generic.List[string]

            # Si casos_activos tiene longitud 0 (0 casos): eliminar todos los PDFs de esas 3 carpetas
            if ($casosActivos.Count -eq 0) {
                foreach ($dir in $targetDirs) {
                    if (-not (Test-Path $dir)) { continue }
                    $pdfFiles = Get-ChildItem -Path $dir -Filter "*.pdf" -File -ErrorAction SilentlyContinue
                    foreach ($f in $pdfFiles) {
                        try {
                            Remove-Item -LiteralPath $f.FullName -Force -ErrorAction Stop
                            $deletedFiles.Add($f.FullName)
                        } catch {
                            try { Remove-Item -Path $f.FullName -Force -ErrorAction SilentlyContinue } catch {}
                            if (-not (Test-Path $f.FullName)) {
                                $deletedFiles.Add($f.FullName)
                            }
                        }
                    }
                }
            } else {
                # Si hay casos: eliminar cualquier PDF cuyo nombre contenga alguno de los IDs en casos_eliminados O cualquier PDF cuyo case_id en el nombre no figure en casos_activos
                foreach ($dir in $targetDirs) {
                    if (-not (Test-Path $dir)) { continue }
                    $pdfFiles = Get-ChildItem -Path $dir -Filter "*.pdf" -File -ErrorAction SilentlyContinue
                    foreach ($f in $pdfFiles) {
                        $fName = $f.Name
                        $shouldDelete = $false

                        # 1. Coincidencia con alguno de los IDs en casos_eliminados
                        foreach ($delId in $casosEliminados) {
                            if ($delId -and $fName.IndexOf($delId, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
                                $shouldDelete = $true
                                break
                            }
                        }

                        # 2. O cualquier PDF cuyo case_id en el nombre no figure en casos_activos
                        if (-not $shouldDelete) {
                            $caseMatch = [regex]::Match($fName, '(HNCH-[A-Za-z0-9-]+|TOX-[A-Za-z0-9-]+)')
                            if ($caseMatch.Success) {
                                $extractedId = $caseMatch.Value
                                $foundInActive = $false
                                foreach ($actId in $casosActivos) {
                                    if ($actId.Equals($extractedId, [System.StringComparison]::OrdinalIgnoreCase)) {
                                        $foundInActive = $true
                                        break
                                    }
                                }
                                if (-not $foundInActive) {
                                    $shouldDelete = $true
                                }
                            }
                        }

                        if ($shouldDelete) {
                            try {
                                Remove-Item -LiteralPath $f.FullName -Force -ErrorAction Stop
                                $deletedFiles.Add($f.FullName)
                            } catch {
                                try { Remove-Item -Path $f.FullName -Force -ErrorAction SilentlyContinue } catch {}
                                if (-not (Test-Path $f.FullName)) {
                                    $deletedFiles.Add($f.FullName)
                                }
                            }
                        }
                    }
                }
            }

            $resObj = @{
                ok = $true
                eliminados = @($deletedFiles)
                deleted_count = $deletedFiles.Count
                deleted_files = @($deletedFiles)
                total_depurados = $deletedFiles.Count
                casos_activos_recibidos = $casosActivos.Count
                casos_eliminados_recibidos = $casosEliminados.Count
                carpetas_escaneadas = @($targetDirs)
            }
            $jsonRes = $resObj | ConvertTo-Json -Depth 5 -Compress
            Send-Response $stream 200 $jsonRes
            continue
        }

        if ($request.Method -eq "POST" -and ($request.Path -eq "/scanpdfs" -or $request.Path -eq "/listpdfs")) {
            $payload = $request.Body | ConvertFrom-Json
            if ($payload.token -ne $Token) {
                Send-Response $stream 403 '{"ok":false,"error":"Token inválido"}'
                continue
            }

            # Carpetas oficiales de generación de informes de los 3 módulos
            $modules = @(
                @{ modalidad = "CONSULTORIO_EXTERNO"; rel = "Consultorio Externo\Generacion PDF Consultorio Externo"; sub = "Consultorio Externo/Generacion PDF Consultorio Externo" },
                @{ modalidad = "INTERCONSULTA"; rel = "Interconsulta\Generacion PDF Interconsulta"; sub = "Interconsulta/Generacion PDF Interconsulta" },
                @{ modalidad = "TELEINTERCONSULTA"; rel = "Teleinterconsulta\Generacion PDF Teleinterconsulta"; sub = "Teleinterconsulta/Generacion PDF Teleinterconsulta" }
            )

            $fileList = New-Object System.Collections.Generic.List[PSObject]

            foreach ($m in $modules) {
                $dirPath = Join-Path $ProjectRoot $m.rel
                if (-not (Test-Path $dirPath)) {
                    $parent = Split-Path $dirPath -Parent
                    if (Test-Path $parent) {
                        $match = Get-ChildItem -Path $parent -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "*Generaci*PDF*" } | Select-Object -First 1
                        if ($match) { $dirPath = $match.FullName }
                    }
                }

                if (Test-Path $dirPath) {
                    $pdfs = Get-ChildItem -Path $dirPath -Filter "*.pdf" -File -ErrorAction SilentlyContinue
                    foreach ($pdf in $pdfs) {
                        $fileList.Add([pscustomobject]@{
                            filename = $pdf.Name
                            basename = $pdf.BaseName
                            path = $pdf.FullName
                            size = $pdf.Length
                            modified = $pdf.LastWriteTime.ToString("o")
                            modalidad = $m.modalidad
                            subcarpeta = $m.sub
                        })
                    }
                }
            }

            $resObj = @{
                ok = $true
                count = $fileList.Count
                files = @($fileList)
            }
            $jsonRes = $resObj | ConvertTo-Json -Depth 5 -Compress
            Send-Response $stream 200 $jsonRes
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
} catch {
    [IO.File]::AppendAllText("C:\Users\Gerson\Desktop\server_trace.log", ("FATAL CRASH IN WHILE: " + $_.Exception.ToString() + "`r`n"))
}
