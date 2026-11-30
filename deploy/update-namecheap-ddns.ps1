[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$HostName,

    [Parameter(Mandatory = $true)]
    [string]$Domain,

    [Parameter(Mandatory = $true)]
    [string]$PasswordFile,

    [string]$StateFile = (Join-Path $env:LOCALAPPDATA "Personal\last-public-ip.txt"),

    [switch]$Force
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $PasswordFile)) {
    throw "DDNS password file not found: $PasswordFile"
}

$password = (Get-Content -LiteralPath $PasswordFile -Raw).Trim()
if ([string]::IsNullOrWhiteSpace($password)) {
    throw "DDNS password file is empty."
}

$ip = (Invoke-RestMethod -Uri "https://api.ipify.org" -TimeoutSec 15).Trim()
if ($ip -notmatch '^(?:\d{1,3}\.){3}\d{1,3}$') {
    throw "Could not read a public IPv4 address (got '$ip')."
}

$stateDirectory = Split-Path -Parent $StateFile
if ($stateDirectory) {
    New-Item -ItemType Directory -Force -Path $stateDirectory | Out-Null
}

if (-not $Force -and (Test-Path -LiteralPath $StateFile)) {
    $lastIp = (Get-Content -LiteralPath $StateFile -Raw).Trim()
    if ($lastIp -eq $ip) {
        Write-Output "Public IPv4 unchanged ($ip); nothing to update."
        return
    }
}

$encodedHost = [uri]::EscapeDataString($HostName)
$encodedDomain = [uri]::EscapeDataString($Domain)
$encodedPassword = [uri]::EscapeDataString($password)
$updateUrl = "https://dynamicdns.park-your-domain.com/update?host=$encodedHost&domain=$encodedDomain&password=$encodedPassword&ip=$ip"

try {
    $response = Invoke-WebRequest -Uri $updateUrl -UseBasicParsing -TimeoutSec 20
    [xml]$xml = $response.Content
    $errorCount = [int]$xml.'interface-response'.ErrCount

    if ($errorCount -ne 0) {
        $details = ($xml.'interface-response'.errors.Error |
            ForEach-Object { $_.'#text' }) -join "; "
        throw "Namecheap rejected the update (ErrCount=$errorCount): $details"
    }
}
catch {
    throw "Namecheap DDNS update failed: $($_.Exception.Message)"
}

Set-Content -LiteralPath $StateFile -Value $ip -Encoding ascii
Write-Output "Updated $HostName.$Domain to $ip."
