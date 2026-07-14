# SESSION CONTEXT — 2026-07-14

> ⚠️ NEXT WORK: Build features. When a feature needs system deps (playwright, rg, ffmpeg, etc.), add to `scripts/install.sh` + `scripts/install.ps1`. `npm install` deps go in `package.json` only — no installer change needed.

## Objective
- Built and shipped the 3-installer suite for AethOS
- Gap analysis: 8 subagents scanned 200+ server files, 50+ frontend files, all configs/docs
- 7 fixes applied and verified across 5 files

## Work State
### Completed
- **`scripts/install.sh`** (275 lines) — bash installer for Linux/macOS/WSL
- **`scripts/install.ps1`** (190 lines) — PowerShell installer for Windows native
- **`scripts/setup.mjs`** (~500 lines) — interactive wizard (master key, AI providers, DB, business info, deploy, apply)
- **`scripts/uninstall.sh`** (NEW) — clean removal for Unix
- **`scripts/uninstall.ps1`** (NEW) — clean removal for Windows

### All 7 Fixes Applied ✅
1. VITE_FOUNDER_KEY in .env output (P0)
2. Playwright Chromium install after npm install (P1)
3. Database migration step if DB configured (P0)
4. Better smoke test — checks /api/config/health + /api/config/status with auth (P1)
5. Build exit code catching (`if ! npm run build... exit 1`) (P1)
6. Teen-friendly status messages per wizard screen (P1)
7. Uninstall scripts for both platforms (P2)

### Syntax verified
- `bash -n install.sh` ✅, `bash -n uninstall.sh` ✅
- `node --check setup.mjs` ✅
- PowerShell parser: install.ps1 ✅, uninstall.ps1 ✅

## Active
- Awaiting Boss direction: what feature/system to build next

## Blocked
- (none)

## How to Add Future Deps
Tell the AI agent: "Add `X` to `scripts/install.sh` and `scripts/install.ps1`" — both files have numbered steps. Npm deps go in `package.json` only.

## Relevant Files
- `scripts/install.sh` — Unix installer
- `scripts/install.ps1` — Windows installer
- `scripts/setup.mjs` — interactive setup wizard
- `scripts/uninstall.sh` — Unix uninstaller
- `scripts/uninstall.ps1` — Windows uninstaller
- `memory/MISSING_FEATURES_TODO.md` — 156-system roadmap
- `memory/MONTH1_BUILD_PLAN.md` — 30-day plan (11/25)
- `.opencode/BUILD_STATUS.md` — 32/156 shipped
