# Launch a DEDICATED Chrome instance for the agent to drive.
#
# Two hard requirements (PRD §5 / §10):
#   1. A separate --user-data-dir. Chrome 136+ refuses --remote-debugging-port on the
#      default profile as a security measure. Sign into your accounts in this profile once.
#   2. This must NOT be the same Chrome you use for the dashboard at localhost:3000, or the
#      agent will navigate away from your HUD / steal focus.
#
# Usage:  npm run chrome     (from repo root)

param(
  [int]$Port = 9222,
  [string]$UserDataDir = "$env:USERPROFILE\.jarvis-chrome"
)

$ErrorActionPreference = 'Stop'

# Resolve the Chrome binary across common install locations.
$candidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) {
  Write-Error "Chrome not found. Looked in: $($candidates -join '; ')"
  exit 1
}

# If CDP is already answering on the port, don't launch a second instance.
try {
  $existing = Invoke-WebRequest -Uri "http://localhost:$Port/json/version" -TimeoutSec 2 -UseBasicParsing
  if ($existing.StatusCode -eq 200) {
    Write-Host "Chrome already running with CDP on port $Port." -ForegroundColor Green
    exit 0
  }
} catch { }

if (-not (Test-Path $UserDataDir)) {
  New-Item -ItemType Directory -Path $UserDataDir | Out-Null
}

Write-Host "Launching agent Chrome:" -ForegroundColor Cyan
Write-Host "  binary : $chrome"
Write-Host "  port   : $Port"
Write-Host "  profile: $UserDataDir"

# Start-Process launches Chrome and returns immediately (non-blocking) so this script
# doesn't tie up the terminal.
Start-Process -FilePath $chrome -ArgumentList @(
  "--remote-debugging-port=$Port",
  "--user-data-dir=$UserDataDir",
  "--no-first-run",
  "--no-default-browser-check",
  "--new-window",
  "about:blank"
)

Write-Host "Agent Chrome started. Sign into your accounts in THIS window once." -ForegroundColor Green
