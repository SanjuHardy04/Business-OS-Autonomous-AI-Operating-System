# PROJECT RULES — AethOS

## 🔴 CRITICAL: NEVER INSTALL WITHOUT APPROVAL
- NEVER run `npm install`, `bun add`, `pip install`, or any package install command without **explicit verbal approval** from Boss first.
- Always ask: "Boss, I need to install X. Approve?"

## 🔴 CRITICAL: NO LINUX-SPECIFIC DEPENDENCIES
- Boss develops on **Windows (native)**. No Linux-only packages.
- No `@rollup/rollup-linux-*`, `@esbuild/linux-*`, or any Linux-specific binaries in dependencies.
- Check every dep before adding: `"os": ["win32"]` or no os restriction = OK. `"os": ["linux"]` = REJECT.

## 🔴 SERVER RUNTIME: Bun on WSL, tsx fallback on Windows native
- **WSL (Linux subsystem):** `bun server/index.ts` — fastest startup (~2s vs ~90s).
- **Windows native (no WSL):** `npx tsx server/index.ts` — fallback when Bun is unavailable.
- `package.json` server script is `"server": "bun server/index.ts"`.

## 🔴 CRITICAL: DETECT PLATFORM FIRST
- Before any command: is this Windows or Linux? Never assume Linux syntax works on Windows.

## Code Standards
- TypeScript strict mode, no `any`, Zod on all inputs
- Named exports over default exports
- No comments in production code

## Architecture
- Frontend: React 19 + Vite 6 + Tailwind CSS v4 + shadcn/ui
- Backend: Hono.js + @hono/node-server + Zod + Drizzle ORM
- Storage: In-memory (fallback) + file-backed config

## Git Rules
- No commits without approval
- No `git reset --hard` or `git clean -fd` without approval
