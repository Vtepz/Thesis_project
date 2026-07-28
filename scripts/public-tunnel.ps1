$ErrorActionPreference = "Stop"

$command = Get-Command cloudflared -ErrorAction SilentlyContinue
$cloudflared = if ($command) {
  $command.Source
} else {
  "C:\Program Files (x86)\cloudflared\cloudflared.exe"
}

if (-not (Test-Path -LiteralPath $cloudflared)) {
  throw "Cloudflare Tunnel is not installed. Run: winget install --id Cloudflare.cloudflared"
}

Write-Host "Starting public MedShift tunnel..."
$projectRoot = Split-Path -Parent $PSScriptRoot
$log = Join-Path $projectRoot ".cloudflared-tunnel.log"
$errorLog = Join-Path $projectRoot ".cloudflared-tunnel-error.log"
$publicUrlFile = Join-Path $projectRoot ".public-url"

Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
Remove-Item -LiteralPath $log, $errorLog -Force -ErrorAction SilentlyContinue

$process = Start-Process -FilePath $cloudflared `
  -ArgumentList "tunnel", "--url", "http://localhost:5173", "--no-autoupdate" `
  -WindowStyle Hidden `
  -RedirectStandardOutput $log `
  -RedirectStandardError $errorLog `
  -PassThru

$publicUrl = $null
for ($attempt = 0; $attempt -lt 30; $attempt += 1) {
  Start-Sleep -Seconds 1
  $output = Get-Content -LiteralPath $errorLog -Raw -ErrorAction SilentlyContinue
  if ($output -match "https://[a-z0-9-]+\.trycloudflare\.com") {
    $publicUrl = $Matches[0]
    break
  }
  if ($process.HasExited) {
    throw "Cloudflare Tunnel stopped before creating a public URL. Check $errorLog"
  }
}

if (-not $publicUrl) {
  Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  throw "Timed out waiting for a Cloudflare public URL. Check $errorLog"
}

Set-Content -LiteralPath $publicUrlFile -Value $publicUrl
Write-Output ""
Write-Output "MedShift public website: $publicUrl"
Write-Output "The QR attendance page will automatically use this address."
Write-Output "Tunnel process ID: $($process.Id)"
