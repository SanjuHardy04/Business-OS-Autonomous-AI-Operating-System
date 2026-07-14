#Requires -Version 7.0
# ──────────────────────────────────────────────
# 🏛️  AETHOS — Autonomous AI Operating System
# Installer (Windows)
# Usage: irm https://aethos.ps1 | iex
#   or:  .\scripts\install.ps1
# ──────────────────────────────────────────────

param(
  [switch]$SkipSetup,
  [switch]$NoBuild,
  [string]$Branch = "main",
  [string]$Dir = ""
)

$AethosVersion = "0.1.0"
$RepoUrl = "https://github.com/YOUR_ORG/aethos.git"
$RepoSSH = "git@github.com:YOUR_ORG/aethos.git"
$InstallDir = if ($Dir) { $Dir } else { Join-Path $env:USERPROFILE "aethos" }
$NodeVersion = "22"
$Fail = $false

function Write-Info  { Write-Host "INFO  $($args[0])" -ForegroundColor Cyan }
function Write-Ok    { Write-Host "OK    $($args[0])" -ForegroundColor Green }
function Write-Warn  { Write-Host "WARN  $($args[0])" -ForegroundColor Yellow }
function Write-Err   { Write-Host "ERROR $($args[0])" -ForegroundColor Red; $global:Fail = $true }

# ── Banner ────────────────────────────────────
Write-Host ""
Write-Host "  ┌────────────────────────────────────┐" -ForegroundColor Cyan
Write-Host "  │  🏛️  AETHOS v$AethosVersion                  │" -ForegroundColor Cyan
Write-Host "  │  Autonomous AI Operating System     │" -ForegroundColor Cyan
Write-Host "  └────────────────────────────────────┘" -ForegroundColor Cyan
Write-Host ""

# ── Step 1: OS check ──────────────────────────
Write-Info "🔍 OS: Windows $([Environment]::OSVersion.Version)"
Write-Ok "PowerShell: $($PSVersionTable.PSVersion)"

# ── Step 2: Check dependencies ────────────────
Write-Info "🔧 Checking dependencies..."

# Git (try scoop/choco first, then PortableGit)
$gitPath = Get-Command "git" -ErrorAction SilentlyContinue
if (-not $gitPath) {
  Write-Warn "Git not found. Installing via Scoop..."
  if (-not (Get-Command "scoop" -ErrorAction SilentlyContinue)) {
    Write-Info "Installing Scoop (user-scoped, no admin needed)..."
    Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
    Invoke-RestMethod get.scoop.sh | Invoke-Expression
  }
  scoop install git 2>$null
  $gitPath = Get-Command "git" -ErrorAction SilentlyContinue
  if (-not $gitPath) {
    Write-Err "Git auto-install failed."
    Write-Err "Install Git manually: https://git-scm.com/download/win"
    exit 1
  }
}
Write-Ok "Git: $(git --version)"

# Node.js >= 20
$nodePath = Get-Command "node" -ErrorAction SilentlyContinue
$nodeOk = $false
if ($nodePath) {
  $nodeVer = [int](node --version -replace 'v','' -replace '\..*','')
  if ($nodeVer -ge 20) {
    $nodeOk = $true
    Write-Ok "Node.js: $(node --version)"
  } else {
    Write-Warn "Node.js $(node --version) is too old. Need >= 20."
  }
}

if (-not $nodeOk) {
  Write-Warn "Node.js not found or too old. Installing via Scoop..."
  if (-not (Get-Command "scoop" -ErrorAction SilentlyContinue)) {
    Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
    Invoke-RestMethod get.scoop.sh | Invoke-Expression
  }
  scoop install nodejs@$NodeVersion 2>$null
  $nodePath = Get-Command "node" -ErrorAction SilentlyContinue
  if (-not $nodePath) {
    Write-Err "Node.js auto-install failed."
    Write-Err "Install Node.js manually: https://nodejs.org/"
    exit 1
  }
  $nodeOk = $true
  Write-Ok "Node.js: $(node --version)"
}

$npmPath = Get-Command "npm" -ErrorAction SilentlyContinue
if (-not $npmPath) {
  Write-Err "npm not found after Node install. Something went wrong."
  exit 1
}
Write-Ok "npm: $(npm --version)"

# ── Step 3: Clone / download ──────────────────
if (Test-Path $InstallDir) {
  Write-Info "Directory '$InstallDir' already exists. Pulling latest..."
  Push-Location $InstallDir
  git fetch origin
  git checkout $Branch
  git pull origin $Branch
  Pop-Location
} else {
  Write-Info "📦 Downloading AethOS..."
  # Try SSH first, fall back to HTTPS
  $sshTest = & ssh -T git@github.com 2>&1 | Out-String
  if ($sshTest -match "successfully") {
    git clone --depth 1 --branch $Branch $RepoSSH $InstallDir
  } else {
    git clone --depth 1 --branch $Branch $RepoUrl $InstallDir
  }
  Write-Ok "Downloaded to: $InstallDir"
}

Push-Location $InstallDir

# ── Step 4: Install dependencies ──────────────
Write-Info "📥 Installing dependencies (this may take 60-120s)..."
npm install --silent 2>&1 | Select-Object -Last 2
Write-Ok "Dependencies installed"

Write-Info "🌐 Installing browser engine for AI agents..."
npx playwright install chromium 2>&1 | Select-Object -Last 2
Write-Ok "Playwright Chromium browser installed"

# ── Step 5: Create data directory ─────────────
Write-Info "🏠 Creating data directory..."
$dataDir = Join-Path $env:USERPROFILE ".business-os"
@("config","data","vectors","keys","logs","backups") | ForEach-Object {
  New-Item -ItemType Directory -Path (Join-Path $dataDir $_) -Force | Out-Null
}
# Restrict key directory permissions (PowerShell 7+)
try { icacls (Join-Path $dataDir "keys") /inheritance:r /grant "$env:USERNAME:(F)" /T /Q 2>$null } catch {}
Write-Ok "Created: $dataDir"

# ── Step 6: Setup wizard ──────────────────────
if (-not $SkipSetup) {
  Write-Info "🧙 Launching setup wizard..."
  node scripts/setup.mjs
} else {
  Write-Info "⏭️  Skipping setup wizard (--SkipSetup)"
  if (-not (Test-Path ".env")) {
    $founderKey = "sk_fnd_$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")"
    @"
PORT=3001
NODE_ENV=development
FOUNDER_MASTER_KEY=$founderKey
"@ | Out-File -FilePath ".env" -Encoding ascii
    Write-Ok "Minimal .env created (run setup later with: node scripts/setup.mjs)"
  }
}

# ── Step 7: Build ─────────────────────────────
if (-not $NoBuild) {
  Write-Info "🏗️  Building frontend..."
  npm run build --silent 2>&1 | Select-Object -Last 3
  Write-Ok "Frontend built"
} else {
  Write-Info "⏭️  Skipping frontend build (--NoBuild)"
}

# ── Done ──────────────────────────────────────
Write-Host ""
Write-Host "  🎉 AETHOS installed successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "  Start the backend:" -ForegroundColor White
Write-Host "    cd $InstallDir"
Write-Host "    node scripts/run-server.cjs"
Write-Host ""
Write-Host "  Start the frontend (separate terminal):" -ForegroundColor White
Write-Host "    cd $InstallDir"
Write-Host "    npm run dev"
Write-Host ""
Write-Host "  Or start both at once:" -ForegroundColor White
Write-Host "    npm run dev:all"
Write-Host ""
Write-Host "  Open in browser:" -ForegroundColor White
Write-Host "    http://localhost:5173"
Write-Host ""
Write-Host "  First login: use your FOUNDER_MASTER_KEY from .env" -ForegroundColor White
Write-Host ""

if ($Fail) {
  Write-Err "Some steps had warnings. Check above for details."
  exit 1
}
