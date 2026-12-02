# Starts the embedded PostgreSQL (if this checkout uses it) and the production
# Next.js server. Safe to run repeatedly: anything already listening is left alone.
# Register it with deploy\register-startup-task.ps1. Logs go to %LOCALAPPDATA%\Personal.
[CmdletBinding()]
param(
    [int]$Port = 3000,
    [int]$DatabasePort = 55432
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $env:LOCALAPPDATA "Personal"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
if (-not (Test-Path -LiteralPath $node)) { throw "Node.js not found. Install Node 20+ from nodejs.org." }

function Test-Listening([int]$p) {
    [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue)
}

function Write-Log([string]$message) {
    "$(Get-Date -Format s) $message" | Add-Content -LiteralPath (Join-Path $logDir "start-site.log")
}

$pgDir = Join-Path $repo ".data\test-pg"
if ((Test-Path -LiteralPath (Join-Path $pgDir "start.mjs")) -and -not (Test-Listening $DatabasePort)) {
    Write-Log "starting embedded PostgreSQL on $DatabasePort"
    Start-Process -FilePath $node -ArgumentList "start.mjs" -WorkingDirectory $pgDir -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logDir "pg.log") -RedirectStandardError (Join-Path $logDir "pg.err.log")
    $deadline = (Get-Date).AddSeconds(90)
    while (-not (Test-Listening $DatabasePort)) {
        if ((Get-Date) -gt $deadline) { Write-Log "PostgreSQL did not start; see pg.err.log"; throw "PostgreSQL did not start." }
        Start-Sleep -Seconds 1
    }
}

if (Test-Listening $Port) {
    Write-Log "port $Port already in use; not starting Next.js"
    return
}

if (-not (Test-Path -LiteralPath (Join-Path $repo ".next\BUILD_ID"))) {
    Write-Log "no production build in .next; run the build first"
    throw "No production build found. Run the build before starting."
}

Write-Log "starting Next.js on 127.0.0.1:$Port"
Start-Process -FilePath $node `
    -ArgumentList "node_modules\next\dist\bin\next", "start", "-H", "127.0.0.1", "-p", "$Port" `
    -WorkingDirectory $repo -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir "next.log") -RedirectStandardError (Join-Path $logDir "next.err.log")
