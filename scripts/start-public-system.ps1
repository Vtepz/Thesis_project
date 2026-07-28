$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot

function Test-ListeningPort([int]$Port) {
  return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-ListeningPort 5000)) {
  Write-Output "Starting MedShift backend..."
  Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev:backend" -WorkingDirectory $projectRoot -WindowStyle Hidden
}

if (-not (Test-ListeningPort 5173)) {
  Write-Output "Starting MedShift frontend..."
  Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev:frontend" -WorkingDirectory $projectRoot -WindowStyle Hidden
}

for ($attempt = 0; $attempt -lt 20; $attempt += 1) {
  if ((Test-ListeningPort 5000) -and (Test-ListeningPort 5173)) {
    break
  }
  Start-Sleep -Seconds 1
}

if (-not (Test-ListeningPort 5000) -or -not (Test-ListeningPort 5173)) {
  throw "Backend or frontend did not start. Run them separately to inspect the error."
}

& (Join-Path $PSScriptRoot "public-tunnel.ps1")
