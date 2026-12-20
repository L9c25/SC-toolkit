# SC Toolkit Installer (After Effects CEP Extension with Git Auto-Update)
$ErrorActionPreference = "Stop"

$repoUrl = "https://github.com/L9c25/SC-toolkit.git"
$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\com.sc.toolkit"

Write-Host "Installing SC Toolkit to $dest ..." -ForegroundColor Cyan

# Enable PlayerDebugMode for unsigned CEP extensions (CSXS 11-16)
foreach ($ver in 11..16) {
    $regPath = "HKCU:\Software\Adobe\CSXS.$ver"
    if (-not (Test-Path $regPath)) {
        New-Item -Path $regPath -Force | Out-Null
    }
    Set-ItemProperty -Path $regPath -Name "PlayerDebugMode" -Value "1" -Type String
}

if (Test-Path (Join-Path $dest ".git")) {
    Write-Host "Existing Git install detected — pulling latest changes..." -ForegroundColor Yellow
    git -C $dest fetch origin main
    git -C $dest reset --hard origin/main
} else {
    if (Test-Path $dest) {
        Remove-Item $dest -Recurse -Force
    }
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    git clone $repoUrl $dest
}

Write-Host "`nDone! Restart After Effects and open: Window > Extensions > SC Toolkit" -ForegroundColor Green
Write-Host "The plugin will automatically check GitHub and update itself every time it opens." -ForegroundColor Gray
