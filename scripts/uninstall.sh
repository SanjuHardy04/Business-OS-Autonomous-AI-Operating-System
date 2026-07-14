#!/usr/bin/env bash
# ──────────────────────────────────────────────
# 🏛️  AETHOS — Autonomous AI Operating System
# Uninstaller (Linux / macOS / WSL)
# Usage: bash scripts/uninstall.sh
# ──────────────────────────────────────────────
set -euo pipefail

# ── Config ────────────────────────────────────
INSTALL_DIR="${AETHOS_DIR:-$HOME/aethos}"
DATA_DIR="$HOME/.business-os"

# ── Colors ────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

info() { echo -e "${CYAN}${BOLD}INFO${NC}  $1"; }
ok()   { echo -e "${GREEN}${BOLD}OK${NC}    $1"; }
warn() { echo -e "${YELLOW}${BOLD}WARN${NC}  $1"; }
err()  { echo -e "${RED}${BOLD}ERROR${NC} $1"; }

# ── Banner ────────────────────────────────────
echo ""
echo -e "${CYAN}${BOLD}  ┌────────────────────────────────────┐${NC}"
echo -e "${CYAN}${BOLD}  │  🏛️  AETHOS — Uninstall               │${NC}"
echo -e "${CYAN}${BOLD}  └────────────────────────────────────┘${NC}"
echo ""

# ── Confirm ──────────────────────────────────
echo -e "${YELLOW}${BOLD}  ⚠️  This will REMOVE AETHOS from your machine.${NC}"
echo ""
echo -e "  ${BOLD}Will delete:${NC}"
echo -e "    • ${INSTALL_DIR}  (AethOS code)"
echo -e "    • ${DATA_DIR}     (config, keys, data, logs)"
echo ""
read -p "  Continue? (y/N): " CONFIRM
if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
  info "Uninstall cancelled."
  exit 0
fi
echo ""

# ── Stop any running AethOS processes ────────
info "🛑 Stopping AethOS processes..."
pkill -f "tsx server/index.ts" 2>/dev/null || true
pkill -f "run-server.cjs" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true
sleep 1
ok "Processes stopped"

# ── Remove install directory ─────────────────
if [ -d "$INSTALL_DIR" ]; then
  info "📂 Removing AethOS from: $INSTALL_DIR"
  rm -rf "$INSTALL_DIR"
  ok "Removed: $INSTALL_DIR"
else
  info "📂 AethOS not found at: $INSTALL_DIR (skipping)"
fi

# ── Remove data directory ────────────────────
if [ -d "$DATA_DIR" ]; then
  info "🗄️  Removing data: $DATA_DIR"
  rm -rf "$DATA_DIR"
  ok "Removed: $DATA_DIR"
else
  info "🗄️  Data directory not found (skipping)"
fi

# ── Remove PATH additions (nvm-based Node) ───
# Check if any profile files reference AETHOS_DIR
for profile in "$HOME/.bashrc" "$HOME/.zshrc" "$HOME/.profile" "$HOME/.bash_profile"; do
  if [ -f "$profile" ]; then
    if grep -q "AETHOS_DIR\|aethos" "$profile" 2>/dev/null; then
      warn "Found AETHOS references in $profile — clean up manually"
    fi
  fi
done

# ── Done ─────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}  ✅ AETHOS has been uninstalled.${NC}"
echo ""
echo -e "  ${YELLOW}Manual cleanup (if any):${NC}"
echo -e "    • Remove AETHOS_DIR from ~/.bashrc / ~/.zshrc"
echo -e "    • Remove nvm-installed Node (optional): nvm uninstall 22"
echo -e "    • package.json global refs: npm uninstall -g aethos"
echo ""
