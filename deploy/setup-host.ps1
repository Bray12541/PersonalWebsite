# One-time setup for the PC that hosts the site (the movies stay on the movie
# PC). Run in PowerShell on the host PC:
#
#   irm https://raw.githubusercontent.com/Bray12541/PersonalWebsite/main/deploy/setup-host.ps1 -OutFile setup-host.ps1
#   powershell -ExecutionPolicy Bypass -File .\setup-host.ps1
#
# It installs Node, Git, Bun and cloudflared (with winget), downloads the
# site, asks for the movie server secret, sets up the database, builds the
# site and adds two startup tasks: "Personal site" (at login) and "Personal
# site updater" (every 5 minutes: pulls GitHub, rebuilds, restarts). Safe to
# run again; it picks up where it stopped.
[CmdletBinding()]
param(
    [string]$Folder = "C:\PersonalSite",
    [string]$Repository = "https://github.com/Bray12541/PersonalWebsite.git",
    [string]$Branch = "main",
    [string]$MediaUrl = "https://media.braybray.xyz"
)

$ErrorActionPreference = "Stop"

function Step([string]$text) { Write-Host "`n== $text" -ForegroundColor Green }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
function Need([string]$command, [string]$package) {
    if (Get-Command $command -ErrorAction SilentlyContinue) { return }
    Step "Installing $package"
    winget install --id $package --exact --silent --accept-source-agreements --accept-package-agreements
    Refresh-Path
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "$command still isn't available. Close this window, open a new PowerShell and run the script again."
    }
}
function Wait-Port([int]$port, [int]$seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
        if ((Get-Date) -gt $deadline) { return $false }
        Start-Sleep -Seconds 1
    }
    return $true
}

# ------------------------------------------------------------------- tools
Refresh-Path
Need "node" "OpenJS.NodeJS.LTS"
Need "git" "Git.Git"
Need "bun" "Oven-sh.Bun"
Need "cloudflared" "Cloudflare.cloudflared"

# -------------------------------------------------------------------- code
if (-not (Test-Path -LiteralPath (Join-Path $Folder ".git"))) {
    Step "Downloading the site to $Folder"
    git clone --branch $Branch $Repository $Folder
    if ($LASTEXITCODE -ne 0) { throw "git clone failed. If the repository is private, sign in to GitHub when asked and run again." }
} else {
    Step "Updating the site in $Folder"
    git -C $Folder pull --ff-only
}
Set-Location -LiteralPath $Folder

# --------------------------------------------------------------------- .env
$envFile = Join-Path $Folder ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
    Write-Host ""
    Write-Host "Copy the .env file from the old PC into $Folder (a USB stick is fine; don't send it over chat)," -ForegroundColor Yellow
    Write-Host "then run this script again." -ForegroundColor Yellow
    exit 1
}
$envText = Get-Content -LiteralPath $envFile -Raw
if ($envText -notmatch '(?m)^MEDIA_SECRET=\S{32,}') {
    Step "Movie server"
    Write-Host "Paste the MEDIA_SECRET that deploy\media\install-media.ps1 showed on the movie PC:"
    $secret = (Read-Host "MEDIA_SECRET").Trim()
    if ($secret.Length -lt 32) { throw "That secret is too short. Run install-media.ps1 on the movie PC to see it." }
    $envText = ($envText -replace '(?m)^(MEDIA_URL|MEDIA_SECRET)=.*\r?\n?', '').TrimEnd()
    $envText += "`r`n`r`n# Movies live on the movie PC (deploy/media)`r`nMEDIA_URL=`"$MediaUrl`"`r`nMEDIA_SECRET=`"$secret`"`r`n"
    Set-Content -LiteralPath $envFile -Value $envText -NoNewline -Encoding UTF8
    Write-Host "Added MEDIA_URL and MEDIA_SECRET to .env."
}

# ----------------------------------------------------------------- database
$pgDir = Join-Path $Folder ".data\test-pg"
if (-not (Test-Path -LiteralPath (Join-Path $pgDir "node_modules\embedded-postgres"))) {
    Step "Setting up the database"
    New-Item -ItemType Directory -Force -Path $pgDir | Out-Null
    Copy-Item -LiteralPath (Join-Path $Folder "deploy\database\package.json"), (Join-Path $Folder "deploy\database\start.mjs") -Destination $pgDir -Force
    Push-Location $pgDir
    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "Installing the database failed." }
    Pop-Location
}
if (-not (Get-NetTCPConnection -LocalPort 55432 -State Listen -ErrorAction SilentlyContinue)) {
    $logDir = Join-Path $env:LOCALAPPDATA "Personal"
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
    Start-Process -FilePath (Get-Command node).Source -ArgumentList "start.mjs" -WorkingDirectory $pgDir -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logDir "pg.log") -RedirectStandardError (Join-Path $logDir "pg.err.log")
    if (-not (Wait-Port 55432 120)) { throw "The database didn't start; see %LOCALAPPDATA%\Personal\pg.err.log" }
}

# -------------------------------------------------------------------- build
Step "Installing packages"
bun install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw "bun install failed." }

Step "Creating the database tables"
node node_modules\prisma\build\index.js migrate deploy
if ($LASTEXITCODE -ne 0) { throw "Database migration failed." }
node node_modules\prisma\build\index.js generate

Step "Building the site (a few minutes)"
$running = (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique
foreach ($id in $running) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
node node_modules\next\dist\bin\next build
if ($LASTEXITCODE -ne 0) { throw "The build failed." }

# -------------------------------------------------------------------- tasks
Step "Adding the startup tasks"
$powershell = "powershell.exe"
$siteAction = New-ScheduledTaskAction -Execute $powershell -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Folder\deploy\start-site.ps1`""
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 0) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "Personal site" -Action $siteAction -Trigger $atLogon -Settings $settings -Force | Out-Null

$updateAction = New-ScheduledTaskAction -Execute $powershell -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Folder\deploy\update-site.ps1`" -Branch $Branch"
$every5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 5)
Register-ScheduledTask -TaskName "Personal site updater" -Action $updateAction -Trigger $every5 -Settings $settings -Force | Out-Null

Step "Starting the site"
Start-ScheduledTask -TaskName "Personal site"
if (Wait-Port 3000 90) { Write-Host "The site is running on http://localhost:3000" -ForegroundColor Green }
else { Write-Host "The site didn't start yet; check %LOCALAPPDATA%\Personal\next.err.log" -ForegroundColor Yellow }

Step "Personal Control"
& (Join-Path $Folder "deploy\control\build.ps1") -Shortcuts

Write-Host @"

Done. What's left (see deploy\MOVING.md):
  1. Open Personal Control -> Backups -> Restore from backup..., pick the backup zip from the old PC.
  2. Cloudflare: create a tunnel for this PC and run its install command here, then point
     braybray.xyz at it (http://localhost:3000).
"@ -ForegroundColor Cyan
