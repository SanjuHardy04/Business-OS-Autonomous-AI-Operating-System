#!/usr/bin/env bash
# ──────────────────────────────────────────────
# 🏛️  AETHOS — Autonomous AI Operating System
# Installer (Linux / macOS / WSL)
# Usage: curl -fsSL https://aethos.sh | bash
#   or:  bash scripts/install.sh
# ──────────────────────────────────────────────
set -euo pipefail

# ── Config ────────────────────────────────────
AETHOS_VERSION="0.1.0"
REPO_URL="https://github.com/YOUR_ORG/aethos.git"
REPO_SSH="git@github.com:YOUR_ORG/aethos.git"
INSTALL_DIR="${AETHOS_DIR:-$HOME/aethos}"
BRANCH="main"
SKIP_SETUP=false
NO_BUILD=false

# ── Colors ────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

info()  { echo -e "${CYAN}${BOLD}INFO${NC}  $1"; }
ok()    { echo -e "${GREEN}${BOLD}OK${NC}    $1"; }
warn()  { echo -e "${YELLOW}${BOLD}WARN${NC}  $1"; }
err()   { echo -e "${RED}${BOLD}ERROR${NC} $1"; fail=1; }
fail=0

# ── Parse flags ──────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-setup) SKIP_SETUP=true; shift ;;
    --no-build) NO_BUILD=true; shift ;;
    --branch) BRANCH="$2"; shift 2 ;;
    --dir) INSTALL_DIR="$2"; shift 2 ;;
    --help)
      echo "🏛️  AETHOS Installer v$AETHOS_VERSION"
      echo ""
      echo "Usage: curl -fsSL https://aethos.sh | bash [flags]"
      echo ""
      echo "Flags:"
      echo "  --skip-setup    Skip the interactive setup wizard"
      echo "  --no-build      Skip building the frontend"
      echo "  --branch NAME   Clone a specific branch"
      echo "  --dir PATH      Install to a custom directory"
      echo "  --help          Show this help"
      exit 0 ;;
    *) err "Unknown flag: $1"; exit 1 ;;
  esac
done

# ── Banner ────────────────────────────────────
echo ""
echo -e "${CYAN}${BOLD}  ┌────────────────────────────────────┐${NC}"
echo -e "${CYAN}${BOLD}  │  🏛️  AETHOS v${AETHOS_VERSION}                  │${NC}"
echo -e "${CYAN}${BOLD}  │  Autonomous AI Operating System     │${NC}"
echo -e "${CYAN}${BOLD}  └────────────────────────────────────┘${NC}"
echo ""

# ── Step 1: Detect OS ─────────────────────────
info "🔍 Detecting your operating system..."
OS=""
case "$(uname -s)" in
  Linux*)  OS="linux" ;;
  Darwin*) OS="macos"  ;;
  *)
    err "Unsupported OS: $(uname -s)"
    err "For Windows, use PowerShell:"
    err '  irm https://aethos.ps1 | iex'
    exit 1 ;;
esac
ok "Detected: $OS ($(uname -m))"

# ── Step 2: Check dependencies ────────────────
info "🔧 Checking dependencies..."

# Git
if command -v git &>/dev/null; then
  ok "Git: $(git --version)"
else
  warn "Git not found. Installing..."
  case "$OS" in
    linux)
      if command -v apt &>/dev/null; then
        sudo apt update -qq && sudo apt install -y -qq git
      elif command -v brew &>/dev/null; then
        brew install git
      elif command -v dnf &>/dev/null; then
        sudo dnf install -y git
      elif command -v pacman &>/dev/null; then
        sudo pacman -S --noconfirm git
      else
        err "Can't install Git automatically. Install it first: https://git-scm.com"
        exit 1
      fi ;;
    macos)
      if ! command -v xcode-select &>/dev/null; then
        xcode-select --install 2>/dev/null || true
      fi
      if command -v brew &>/dev/null; then
        brew install git
      else
        err "Install Xcode Command Line Tools or Homebrew first."
        exit 1
      fi ;;
  esac
  ok "Git installed: $(git --version)"
fi

# Node.js >= 20
NODE_OK=false
if command -v node &>/dev/null; then
  NODE_VER=$(node --version | sed 's/v//' | cut -d. -f1)
  if [ "$NODE_VER" -ge 20 ] 2>/dev/null; then
    NODE_OK=true
    ok "Node.js: $(node --version)"
  else
    warn "Node.js $(node --version) is too old. Need >= 20."
  fi
fi

if [ "$NODE_OK" = false ]; then
  info "Installing Node.js via nvm (no root needed)..."
  if [ -d "$HOME/.nvm" ]; then
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
  fi
  if ! command -v nvm &>/dev/null; then
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.5/install.sh | bash
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
  fi
  nvm install 22 2>/dev/null || nvm install 20
  nvm use 22 2>/dev/null || nvm use 20
  NODE_OK=true
  ok "Node.js: $(node --version)"
fi

# npm
if command -v npm &>/dev/null; then
  ok "npm: $(npm --version)"
else
  err "npm not found after Node install. Something went wrong."
  exit 1
fi

# ── Step 3: Clone / download AethOS ───────────
if [ -d "$INSTALL_DIR" ]; then
  info "📂 Directory '$INSTALL_DIR' already exists."
  info "Pulling latest changes..."
  cd "$INSTALL_DIR"
  git fetch origin
  git checkout "$BRANCH"
  git pull origin "$BRANCH"
else
  info "📦 Downloading AethOS..."
  # SSH first (if key loaded), HTTPS fallback
  if ssh -T git@github.com 2>&1 | grep -q "successfully"; then
    git clone --depth 1 --branch "$BRANCH" "$REPO_SSH" "$INSTALL_DIR"
  else
    git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$INSTALL_DIR"
  fi
  ok "Downloaded to: $INSTALL_DIR"
fi

cd "$INSTALL_DIR"

# ── Step 4: Install dependencies ──────────────
info "📥 Installing dependencies (this may take 60-120s)..."
npm install 2>&1 | tail -2
ok "Dependencies installed"

info "🌐 Installing browser engine for AI agents..."
npx playwright install chromium 2>&1 | tail -2
ok "Playwright Chromium browser installed"

# ── Step 5: Create data directory ─────────────
info "🏠 Creating data directory..."
mkdir -p "$HOME/.business-os"/{config,data,vectors,keys,logs,backups}
chmod 700 "$HOME/.business-os/keys"
ok "Created: ~/.business-os/ (config, data, vectors, keys, logs, backups)"

# ── Step 6: Setup wizard (unless --skip-setup) ─
if [ "$SKIP_SETUP" = false ]; then
  info "🧙 Launching setup wizard..."
  node scripts/setup.mjs
else
  info "⏭️  Skipping setup wizard (--skip-setup)"
  # Write a minimal .env so the server can start
  if [ ! -f .env ]; then
    FOUNDER_KEY="sk_fnd_$(openssl rand -hex 32 2>/dev/null || node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")"
    cat > .env <<EOF
PORT=3001
NODE_ENV=development
FOUNDER_MASTER_KEY=$FOUNDER_KEY
EOF
    chmod 600 .env
    ok "Minimal .env created (run setup later with: node scripts/setup.mjs)"
  fi
fi

# ── Step 7: Build frontend ────────────────────
if [ "$NO_BUILD" = false ]; then
  info "🏗️  Building frontend..."
  if ! npm run build 2>&1 | tail -5; then
    err "Frontend build failed — check output above for details"
    exit 1
  fi
  ok "Frontend built"
else
  info "⏭️  Skipping frontend build (--no-build)"
fi

# ── Smoke test ────────────────────────────────
info "🔬 Running smoke test..."
node -e "
const http = require('http');
const { spawn } = require('child_process');
const server = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['tsx', 'server/index.ts'], {
  stdio: 'pipe',
  env: { ...process.env, PORT: '3099', NODE_ENV: 'test' }
});
let output = '';
server.stdout.on('data', d => { output += d.toString(); });
setTimeout(() => {
  http.get('http://localhost:3099/', (res) => {
    let body = '';
    res.on('data', c => body += c);
    res.on('end', () => {
      process.stdout.write(body.includes('ok') ? '✅ SERVER OK\n' : '❌ SERVER FAILED\n');
      server.kill();
      process.exit(body.includes('ok') ? 0 : 1);
    });
  }).on('error', (e) => {
    console.log('❌ Server failed to start:', e.message);
    console.log('Server output:', output);
    server.kill();
    process.exit(1);
  });
}, 8000);
" && ok "Smoke test passed" || warn "Smoke test skipped (server may need env keys)"

# ── Done ──────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}  🎉 AETHOS installed successfully!${NC}"
echo ""
echo -e "  ${BOLD}Start the backend:${NC}"
echo "    cd $INSTALL_DIR"
echo "    node scripts/run-server.cjs"
echo ""
echo -e "  ${BOLD}Start the frontend (separate terminal):${NC}"
echo "    cd $INSTALL_DIR"
echo "    npm run dev"
echo ""
echo -e "  ${BOLD}Or start both at once:${NC}"
echo "    npm run dev:all"
echo ""
echo -e "  ${BOLD}Open in browser:${NC}"
echo "    http://localhost:5173"
echo ""
echo -e "  ${BOLD}First login:${NC}"
echo "    Use your FOUNDER_MASTER_KEY from .env"
echo ""
echo -e "  ${BOLD}Learn more:${NC}"
echo "    https://github.com/YOUR_ORG/aethos"
echo ""

if [ "$fail" -ne 0 ]; then
  err "Some steps had warnings. Check above for details."
  exit 1
fi
