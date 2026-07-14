#Requires -Version 7.0
# ──────────────────────────────────────────────
# 🏛️  AETHOS — Autonomous AI Operating System
# Uninstaller (Windows)
# Usage: .\scripts\uninstall.ps1
# ──────────────────────────────────────────────

param(
  [switch]$Force
)

$InstallDir = Join-Path $env:USERPROFILE "aethos"
$DataDir = Join-Path $env:USERPROFILE ".business-os"

function Write-Info  { Write-Host "INFO  $($args[0])" -ForegroundColor Cyan }
function Write-Ok    { Write-Host "OK    $($args[0])" -ForegroundColor Green }
function Write-Warn  { Write-Host "WARN  $($args[0])" -ForegroundColor Yellow }
function Write-Err   { Write-Host "ERROR $($args[0])" -ForegroundColor Red }

# ── Banner ────────────────────────────────────
Write-Host ""
Write-Host "  ┌────────────────────────────────────┐" -ForegroundColor Cyan
Write-Host "  │  🏛️  AETHOS — Uninstall               │" -ForegroundColor Cyan
Write-Host "  └────────────────────────────────────┘" -ForegroundColor Cyan
Write-Host ""

# ── Confirm ──────────────────────────────────
if (-not $Force) {
  Write-Host "  ⚠️  This will REMOVE AETHOS from your machine." -ForegroundColor Yellow
  Write-Host ""
  Write-Host "  Will delete:" -ForegroundColor White
  Write-Host "    • $InstallDir  (AethOS code)"
  Write-Host "    • $DataDir     (config, keys, data, logs)"
  Write-Host ""
  $confirm = Read-Host "  Continue? (y/N)"
  if ($confirm -notmatch '^[Yy]') {
    Write-Info "Uninstall cancelled."
    exit 0
  }
  Write-Host ""
}

# ── Stop any running AethOS processes ────────
Write-Info "🛑 Stopping AethOS processes..."
Get-Process | Where-Object { $_.ProcessName -match 'node|tsx|vite' } | ForEach-Object {
  try { $_.Kill() } catch {}
}
Start-Sleep -Seconds 1
Write-Ok "Processes stopped"

# ── Remove install directory ─────────────────
if (Test-Path $InstallDir) {
  Write-Info "📂 Removing AethOS from: $InstallDir"
  Remove-Item -Recurse -Force $InstallDir -ErrorAction SilentlyContinue
  Write-Ok "Removed: $InstallDir"
} else {
  Write-Info "📂 AethOS not found at: $InstallDir (skipping)"
}

# ── Remove data directory ────────────────────
if (Test-Path $DataDir) {
  Write-Info "🗄️  Removing data: $DataDir"
  Remove-Item -Recurse -Force $DataDir -ErrorAction SilentlyContinue
  Write-Ok "Removed: $DataDir"
} else {
  Write-Info "🗄️  Data directory not found (skipping)"
}

# ── Done ─────────────────────────────────────
Write-Host ""
Write-Host "  ✅ AETHOS has been uninstalled." -ForegroundColor Green
Write-Host ""
