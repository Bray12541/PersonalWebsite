# Starts the movie server (media-server.mjs) hidden if it isn't running.
# Run at login and every 5 minutes by the "Personal movies" task, so it
# comes back by itself if it ever stops. Log: %LOCALAPPDATA%\Personal\media-server.log
[CmdletBinding()]
param([int]$Port = 3200)

$ErrorActionPreference = "Stop"
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { exit 0 }

$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
$logDir = Join-Path $env:LOCALAPPDATA "Personal"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

Start-Process -FilePath $node -ArgumentList "`"$PSScriptRoot\media-server.mjs`"" -WorkingDirectory $PSScriptRoot -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir "media-server.out.log") -RedirectStandardError (Join-Path $logDir "media-server.err.log")
