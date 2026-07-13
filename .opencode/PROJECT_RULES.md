# PROJECT RULES — AethOS

## 🔴 CRITICAL: SESSION START — AUTO-READ ALL MEMORY & GIVE STATUS
**Applies to EVERY new session (any AI agent, any tool). No exceptions.**

1. **Before doing anything else**, automatically read ALL project memory and
   project-related files. Do NOT wait for a command. Do NOT skip files.
2. After reading, give Boss a concise briefing covering exactly three things:
   - **Where we are** — current build phase, systems completed / remaining, test status.
   - **What's completed** — recent builds, fixes, and lessons from the last session(s).
   - **What's next** — the recommended next system/action and why.
3. **Read order (every session):**
   - `memory/PROJECT_MEMORY.md` (full project context — 38 agents, architecture, files map)
    - `.opencode/BUILD_STATUS.md` (current build progress, 156-system scope)
   - `.opencode/SESSION_CONTEXT.md` (last session state + key decisions)
   - `.opencode/BUILD_CHECKLIST.md` (build & bug fix checklists + known bug patterns)
   - `.opencode/PROJECT_RULES.md` (this file — rules + session-start rule)
   - `memory/MONTH1_BUILD_PLAN.md` (active build plan, 25 tracked items, current 0/25)
   - `memory/ROADMAP_4MONTH.md` (4-month battle plan)
    - `memory/MISSING_FEATURES_TODO.md` (all 156 systems, detailed)
   - `README.md`, `LOOP.md`, `memory/loop-run-log.md`
   - `docs/architecture/THE_BUSINESS_OS_BIBLE.md`, `docs/architecture/PHASE_3_GAP_ANALYSIS.md`
   - `docs/ops/TESTING_MEMORY.md`, `docs/ops/AUDIT_REPORT.md`, `docs/ops/bug-fixing-todo.md`, `docs/ops/bug-fixing-log.md`
   - `docs/deployment/FINAL_PRODUCTION_SETUP.md`, `docs/deployment/DEPLOY_VERCEL_FORTRESS.md`
   - `skills/loop-triage/SKILL.md`
4. Also scan the live codebase (top-level dirs: `server/`, `src/`, `components/`,
   `lib/`, `hooks/`, `scripts/`) so the briefing reflects actual current code, not just docs.
5. If memory files contradict each other or the code, flag the conflict to Boss in the briefing.
6. **Do not auto-edit anything during this load** (report-only, like L1 triage) unless Boss
   explicitly instructs an action.

> This rule replaces the old "read on demand" behaviour. Boss wants full context loaded
> automatically at the start of every session so the briefing is always current.

---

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

## 🔴 POST-BUILD: "now update" — Auto-update all tracking files
When Boss says **"now update"**, immediately read `skills/update-build-state/SKILL.md` and
execute every instruction. This updates all 18 tracking files across `memory/`, `.opencode/`,
`docs/ops/`, and root — never miss a file.

**No asking. No skipping. Every file checked, every file updated.**

## 🔴 BUILD & BUG FIX CHECKLIST — See `.opencode/BUILD_CHECKLIST.md`
**Every new system (#53, #64, #141, #146, #21, #34, etc.) MUST pass ALL checks.
Read `.opencode/BUILD_CHECKLIST.md` before every build or bug fix — auto-triggered by session read order.**

**After any bug fix, append to `docs/ops/bug-fixing-log.md` + mark `[x]` in `docs/ops/bug-fixing-todo.md`.**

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
