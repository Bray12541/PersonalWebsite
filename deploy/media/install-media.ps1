# One-time setup for the movie PC (the PC that keeps the movie files).
# Creates media.env (with a new MEDIA_SECRET unless one exists), adds the
# "Personal movies" task (at login + every 5 minutes) and starts the movie
# server. With -RetireSite it also stops running the website on this PC:
# use that only once the site is live on the host PC.
#
#   powershell -ExecutionPolicy Bypass -File deploy\media\install-media.ps1
#   powershell -ExecutionPolicy Bypass -File deploy\media\install-media.ps1 -RetireSite
[CmdletBinding()]
param(
    [string]$SiteUrl = "https://braybray.xyz",
    [switch]$RetireSite
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path $PSScriptRoot "media.env"

foreach ($tool in "node", "ffmpeg", "ffprobe") {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool isn't installed or isn't on PATH." }
}

function Read-EnvValue([string]$file, [string]$key) {
    if (-not (Test-Path -LiteralPath $file)) { return $null }
    foreach ($line in Get-Content -LiteralPath $file) {
        if ($line -match "^\s*$key\s*=\s*(.*)$") { return $Matches[1].Trim().Trim('"').Trim("'") }
    }
    return $null
}

$secret = Read-EnvValue $envFile "MEDIA_SECRET"
$siteInFile = Read-EnvValue $envFile "SITE_URL"
if (-not $secret -or $secret.Length -lt 32 -or $siteInFile -ne $SiteUrl) {
    if (-not $secret -or $secret.Length -lt 32) {
        $bytes = New-Object byte[] 32
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $secret = -join ($bytes | ForEach-Object { $_.ToString("x2") })
    }
    $videoDir = Read-EnvValue (Join-Path $repo ".env") "VIDEO_DIR"
    if (-not $videoDir) { $videoDir = "D:/PersonalVideos" }
    @(
        "# Movie server settings. Keep this file private.",
        "SITE_URL=$SiteUrl",
        "MEDIA_SECRET=$secret",
        "VIDEO_DIR=$videoDir",
        "PORT=3200"
    ) | Set-Content -LiteralPath $envFile -Encoding UTF8
    Write-Host "Wrote $envFile"
}

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSScriptRoot\start-media.ps1`""
$triggers = @(
    (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"),
    (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5))
)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "Personal movies" -Action $action -Trigger $triggers -Settings $settings -Force | Out-Null

# Restart so a changed media.env is picked up.
$running = (Get-NetTCPConnection -LocalPort 3200 -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique
foreach ($id in $running) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1
& (Join-Path $PSScriptRoot "start-media.ps1")
Start-Sleep -Seconds 2
if (Get-NetTCPConnection -LocalPort 3200 -State Listen -ErrorAction SilentlyContinue) { Write-Host "Movie server is running on 127.0.0.1:3200." -ForegroundColor Green }
else { Write-Host "Movie server didn't start; see %LOCALAPPDATA%\Personal\media-server.err.log" -ForegroundColor Yellow }

if ($RetireSite) {
    Write-Host "Stopping the website on this PC (it runs on the host PC now)..."
    Get-Process PersonalControl -ErrorAction SilentlyContinue | Stop-Process -Force
    Disable-ScheduledTask -TaskName "Personal site" -ErrorAction SilentlyContinue | Out-Null
    foreach ($port in 3000, 55432) {
        $ids = (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique
        foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    }
    Write-Host "Done. The 'Personal site' task is disabled (re-enable it in Task Scheduler to undo)." -ForegroundColor Green
    Write-Host "Don't reopen Personal Control on this PC for now: it would restart the old site." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "MEDIA_SECRET (the host PC's setup asks for it; treat it like a password):" -ForegroundColor Cyan
Write-Host $secret
Write-Host ""
Write-Host "Drop movies into: $(Read-EnvValue $envFile 'VIDEO_DIR')\inbox   (inbox\sis for Sis Movies)" -ForegroundColor Cyan
