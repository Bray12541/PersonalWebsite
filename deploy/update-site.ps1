# Keeps the site on this PC up to date with GitHub. Run every few minutes by
# the "Personal site updater" task (deploy\setup-host.ps1 creates it).
# When the branch has new commits it fast-forwards, installs packages if they
# changed, applies database migrations, rebuilds and restarts the site. If the
# build fails it goes back to the previous commit and rebuilds that, so the
# site keeps running. Never touches .env, .data or uploads.
# Log: %LOCALAPPDATA%\Personal\update-site.log
[CmdletBinding()]
param(
    [string]$Branch = "main",
    [int]$Port = 3000,
    [switch]$Force   # rebuild even if nothing changed
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $env:LOCALAPPDATA "Personal"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir "update-site.log"
$lock = Join-Path $logDir "update-site.lock"

function Write-Log([string]$message) {
    "$(Get-Date -Format s) $message" | Add-Content -LiteralPath $log
    Write-Host $message
}

# Runs a program, appends its output to the log, returns $true on exit code 0.
function Invoke-Step([string]$file, [string[]]$arguments) {
    $out = [System.IO.Path]::GetTempFileName()
    $err = [System.IO.Path]::GetTempFileName()
    try {
        $process = Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $repo -NoNewWindow -Wait -PassThru `
            -RedirectStandardOutput $out -RedirectStandardError $err
        Get-Content -LiteralPath $out, $err -ErrorAction SilentlyContinue | Where-Object { $_.Trim() } |
            ForEach-Object { "    $_" } | Add-Content -LiteralPath $log
        return $process.ExitCode -eq 0
    } finally {
        Remove-Item -LiteralPath $out, $err -ErrorAction SilentlyContinue
    }
}

function Invoke-Git([string[]]$arguments) {
    $output = & git -C $repo @arguments 2>$null
    if ($LASTEXITCODE -ne 0) { throw "git $($arguments -join ' ') failed" }
    return ($output -join "`n").Trim()
}

function Stop-Site {
    $ids = (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue).OwningProcess | Sort-Object -Unique
    foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
    for ($i = 0; $i -lt 20 -and (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 500 }
}

function Build-Site([bool]$installPackages) {
    $node = (Get-Command node.exe).Source
    if ($installPackages) {
        Write-Log "installing packages"
        if (-not (Invoke-Step (Get-Command bun).Source @("install", "--frozen-lockfile"))) { return $false }
    }
    Write-Log "applying database migrations"
    if (-not (Invoke-Step $node @("node_modules\prisma\build\index.js", "migrate", "deploy"))) { return $false }
    # A locked engine file makes generate complain even though the client is written.
    [void](Invoke-Step $node @("node_modules\prisma\build\index.js", "generate"))
    Write-Log "building"
    return (Invoke-Step $node @("node_modules\next\dist\bin\next", "build"))
}

function Start-Site {
    Start-ScheduledTask -TaskName "Personal site"
    $deadline = (Get-Date).AddSeconds(90)
    while (-not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) {
        if ((Get-Date) -gt $deadline) { Write-Log "the site didn't start within 90 seconds; see next.err.log"; return }
        Start-Sleep -Seconds 2
    }
    Write-Log "site is up"
}

# One run at a time (a stale lock from a crash expires after an hour).
if ((Test-Path -LiteralPath $lock) -and ((Get-Date) - (Get-Item -LiteralPath $lock).LastWriteTime).TotalMinutes -lt 60) { exit 0 }
Set-Content -LiteralPath $lock -Value $PID

try {
    try { [void](Invoke-Git @("fetch", "--quiet", "origin", $Branch)) }
    catch { Write-Log "couldn't reach GitHub; trying again next time"; exit 0 }

    $before = Invoke-Git @("rev-parse", "HEAD")
    $target = Invoke-Git @("rev-parse", "origin/$Branch")
    if ($before -eq $target -and -not $Force) { exit 0 }

    if ($before -ne $target) {
        & git -C $repo merge-base --is-ancestor HEAD "origin/$Branch" 2>$null
        if ($LASTEXITCODE -ne 0) { Write-Log "this copy has commits GitHub doesn't; not updating (fix by hand)"; exit 1 }
        $changed = Invoke-Git @("diff", "--name-only", $before, $target)
        Write-Log "updating $($before.Substring(0, 7)) -> $($target.Substring(0, 7))"
        [void](Invoke-Git @("merge", "--ff-only", "--quiet", "origin/$Branch"))
    } else {
        $changed = ""
        Write-Log "rebuilding (forced)"
    }
    $packages = $changed -match '(?m)^(package\.json|bun\.lock)$'

    Stop-Site
    if (Build-Site $packages) {
        Write-Log "build ok"
    } elseif ($before -ne $target) {
        Write-Log "BUILD FAILED; going back to $($before.Substring(0, 7))"
        [void](Invoke-Git @("reset", "--hard", "--quiet", $before))
        if (-not (Build-Site $packages)) { Write-Log "the previous version didn't build either; see the log above" }
    } else {
        Write-Log "BUILD FAILED; see the log above"
    }
    Start-Site
} finally {
    Remove-Item -LiteralPath $lock -ErrorAction SilentlyContinue
}
