[CmdletBinding()]
param([switch]$Build)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$siteUrl = 'http://localhost:8080'
$jar = Join-Path $projectRoot 'target\bookmatrix.jar'
$appLog = Join-Path $projectRoot 'target\bookmatrix.out.log'
$errorLog = Join-Path $projectRoot 'target\bookmatrix.err.log'

function Get-BookMatrixListener {
    $listeners = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
    foreach ($ownerId in ($listeners | Select-Object -ExpandProperty OwningProcess -Unique)) {
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerId"
        $runsJar = $owner.CommandLine -match '(?i)\s-jar\s+(?:"(?:[^"]*[\\/])?bookmatrix\.jar"|(?:[^\s"]*[\\/])?bookmatrix\.jar)(?:\s|$)'
        $runsMainClass = $owner.CommandLine -match '\scom\.bookmatrix\.BookMatrixApplication(?:\s|$)'
        if ($owner.Name -ne 'java.exe' -or (-not $runsJar -and -not $runsMainClass)) {
            throw "Port 8080 is already in use by another process (PID $ownerId). Free that port before starting BookMatrix."
        }
    }
    return $listeners
}

function Wait-BookMatrixHealth {
    param([switch]$Starting)

    $deadline = (Get-Date).AddSeconds(35)
    do {
        try {
            $health = Invoke-RestMethod -Uri "$siteUrl/api/health" -TimeoutSec 3
        } catch {
            # Tomcat or MySQL may still be starting.
            $health = $null
        }
        if ($health.data.application -eq 'UP' -and $health.data.database -eq 'UP' -and (Get-BookMatrixListener)) {
            return
        }
        Start-Sleep -Seconds 1
    } while ((Get-Date) -lt $deadline)

    if ($Starting) {
        throw "BookMatrix did not pass its health check. Check '$appLog' and '$errorLog'."
    }
    throw "BookMatrix is listening on 8080, but its health check failed. Check the running app's log and the database settings in .env."
}

Push-Location -LiteralPath $projectRoot
try {
    if (-not (Test-Path -LiteralPath '.env' -PathType Leaf)) {
        throw 'Missing .env. Configure the BookMatrix database before running this script.'
    }
    $databaseUrl = $env:SPRING_DATASOURCE_URL
    if (-not $databaseUrl) { $databaseUrl = $env:DB_URL }
    if (-not $databaseUrl) {
        $databaseSetting = Select-String -LiteralPath '.env' -Pattern '^\s*DB_URL\s*=' | Select-Object -Last 1
        if ($databaseSetting) { $databaseUrl = ($databaseSetting.Line -split '=', 2)[1].Trim() }
    }
    if ($databaseUrl -notmatch '^jdbc:mysql://(?:127\.0\.0\.1|localhost):3307/bookmatrix_dev(?:\?|$)') {
        throw 'Set DB_URL to the local bookmatrix_dev database on port 3307. Check .env and any database URL overrides in your shell.'
    }

    $listeners = Get-BookMatrixListener
    if ($listeners -and $Build) {
        throw 'BookMatrix is already running. Stop it before rebuilding the JAR.'
    }

    & (Join-Path $PSScriptRoot 'start-local-mysql.ps1')

    if ($listeners) {
        Wait-BookMatrixHealth
        Write-Output "BookMatrix is already running at $siteUrl. MySQL and the website are healthy."
        return
    }

    $java = Get-Command java.exe -CommandType Application -ErrorAction SilentlyContinue
    if (-not $java) { throw 'Java was not found on PATH. Install JDK 21 or later to launch BookMatrix.' }

    if ($Build -or -not (Test-Path -LiteralPath $jar -PathType Leaf)) {
        $maven = Get-Command mvn.cmd -CommandType Application -ErrorAction SilentlyContinue
        if (-not $maven) { throw 'Maven was not found on PATH. Install Maven to build BookMatrix.' }
        Write-Output 'Building BookMatrix...'
        & $maven.Source '-DskipTests' 'package'
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $jar -PathType Leaf)) {
            throw 'The Maven build failed. Review the build output above.'
        }
    }

    Start-Process -FilePath $java.Source -ArgumentList "-jar `"$jar`" --server.port=8080" `
        -WorkingDirectory $projectRoot -WindowStyle Hidden `
        -RedirectStandardOutput $appLog -RedirectStandardError $errorLog
    Wait-BookMatrixHealth -Starting
    Write-Output "BookMatrix is ready at $siteUrl. MySQL and the website are healthy."
} finally {
    Pop-Location
}
