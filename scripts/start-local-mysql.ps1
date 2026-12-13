$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$localRoot = Join-Path $projectRoot '.local-mysql'
$config = Join-Path $localRoot 'my.ini'
$server = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'

if (-not (Test-Path -LiteralPath $config)) {
    throw 'The BookMatrix MySQL data directory is missing. Set up the local database before starting it.'
}

$expectedConfig = [regex]::Escape($config.Replace('\', '/'))
function Test-BookMatrixMySqlProcess($ServerProcess) {
    $command = ([string]$ServerProcess.CommandLine).Replace('\', '/')
    return $ServerProcess.Name -eq 'mysqld.exe' -and
        $command -match "(?:^|\s)`"?--defaults-file=`"?$expectedConfig`"?(?=\s|$)"
}

# MySQL closes the port before it finishes shutting down and releases its data files.
$deadline = (Get-Date).AddSeconds(20)
while ($true) {
    $listeners = Get-NetTCPConnection -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue
    if ($listeners) {
        foreach ($connection in $listeners) {
            $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)"
            if ($connection.LocalAddress -ne '127.0.0.1' -or -not (Test-BookMatrixMySqlProcess $owner)) {
                throw "Port 3307 is already in use by a different listener (PID $($connection.OwningProcess))."
            }
        }
        Write-Output 'BookMatrix MySQL is already listening on port 3307.'
        return
    }
    $localServer = Get-CimInstance Win32_Process -Filter "Name='mysqld.exe'" |
        Where-Object { Test-BookMatrixMySqlProcess $_ }
    if (-not $localServer) { break }
    if ((Get-Date) -ge $deadline) {
        throw "BookMatrix MySQL is still starting or shutting down. Check '$localRoot\mysql.err'."
    }
    Start-Sleep -Seconds 1
}

if (-not (Test-Path -LiteralPath $server -PathType Leaf)) {
    throw 'MySQL Server 8.0 is not installed at the expected path.'
}

$null = Start-Process -FilePath $server -ArgumentList "--defaults-file=`"$config`"" -WindowStyle Hidden
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    Start-Sleep -Seconds 1
    $listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3307 -State Listen -ErrorAction SilentlyContinue
    if ($listener) {
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        if (-not (Test-BookMatrixMySqlProcess $owner)) {
            throw "Port 3307 is already in use by a different listener (PID $($listener.OwningProcess))."
        }
        Write-Output 'BookMatrix MySQL started on port 3307.'
        return
    }
}
throw "BookMatrix MySQL did not start. Check $localRoot\mysql.err"
