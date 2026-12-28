#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Get-LanIp {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress -notlike "127.*" -and
            $_.IPAddress -notlike "169.254.*" -and
            $_.InterfaceAlias -notmatch "Loopback|vEthernet|WSL|Docker|VMware|VirtualBox" -and
            $_.PrefixOrigin -in @("Dhcp", "Manual")
        } |
        Sort-Object InterfaceMetric |
        Select-Object -First 1 -ExpandProperty IPAddress
    if ($ip) { return $ip }
    return "localhost"
}

function New-RandomHexKey {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    return ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example"
}

$envLines = Get-Content ".env"
$hasMasterKey = $false
$updatedLines = foreach ($line in $envLines) {
    if ($line -match "^MASTER_KEY=(.*)$") {
        $val = $Matches[1].Trim()
        if ([string]::IsNullOrWhiteSpace($val)) {
            $val = New-RandomHexKey
            Write-Host "Generated new MASTER_KEY in .env"
        }
        $hasMasterKey = $true
        "MASTER_KEY=$val"
    }
    elseif ($line -match "^HOST_IP=") {
        $detectedIp = Get-LanIp
        "HOST_IP=$detectedIp"
    }
    else {
        $line
    }
}

if (-not $hasMasterKey) {
    $updatedLines += "MASTER_KEY=$(New-RandomHexKey)"
    Write-Host "Added MASTER_KEY to .env"
}

Set-Content ".env" $updatedLines -Encoding UTF8

$hostIp = ($updatedLines | Where-Object { $_ -match "^HOST_IP=(.*)$" } | Select-Object -First 1) -replace "^HOST_IP=", ""
if ([string]::IsNullOrWhiteSpace($hostIp)) { $hostIp = "localhost" }

Write-Host "Starting Veridoc Docker stack (HOST_IP=$hostIp)..."
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Ensuring database is seeded (safe if already seeded)..."
docker compose exec -T api npm run seed
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Veridoc is ready!" -ForegroundColor Green
Write-Host "  Web (local) : http://localhost:5173"
Write-Host "  Web (LAN)   : http://${hostIp}:5173"
Write-Host "  Mobile Expo : exp://${hostIp}:8081"
