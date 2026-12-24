# Starts Hubertech SteamFinder and opens it in the default browser. Works in Windows PowerShell 5.1.
# -Rebuild builds the web app again; otherwise that happens only when it has never been built.
param([switch]$Rebuild)

$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:5190'
$api = Join-Path $PSScriptRoot 'src\Hubertech.SteamFinder.Api'
$web = Join-Path $PSScriptRoot 'src\web'

function Test-SteamFinder {
    try {
        $health = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 2
        return $health.status -eq 'ok'
    }
    catch { return $false }
}

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command $($Arguments -join ' ') failed with exit code $LASTEXITCODE." }
}

if (Test-SteamFinder) {
    Write-Host "SteamFinder is already running at $url"
    Start-Process $url
    return
}

if ($Rebuild -or -not (Test-Path (Join-Path $api 'wwwroot\index.html'))) {
    Push-Location $web
    try {
        if (-not (Test-Path 'node_modules')) { Invoke-Checked 'npm.cmd' @('ci') }
        Invoke-Checked 'npm.cmd' @('run', 'build')
    }
    finally { Pop-Location }
}

Push-Location $PSScriptRoot # global.json here selects the SDK.
try { Invoke-Checked 'dotnet' @('build', $api, '-c', 'Release', '-v', 'quiet', '--nologo') }
finally { Pop-Location }

# Running the program itself, not "dotnet run", leaves a single process to stop.
$exe = Join-Path $api 'bin\Release\net10.0\Hubertech.SteamFinder.Api.exe'
$server = Start-Process -FilePath $exe -WorkingDirectory $api -NoNewWindow -PassThru
try {
    $deadline = (Get-Date).AddSeconds(30)
    while (-not (Test-SteamFinder)) {
        if ($server.HasExited) { throw "The API stopped during startup. Is another program using port 5190?" }
        if ((Get-Date) -gt $deadline) { throw 'The API did not respond within 30 seconds.' }
        Start-Sleep -Milliseconds 300
    }
    Start-Process $url
    Write-Host "SteamFinder is running at $url. Press Ctrl+C to stop it."
    Wait-Process -Id $server.Id
}
finally {
    if (-not $server.HasExited) { Stop-Process -Id $server.Id }
}
