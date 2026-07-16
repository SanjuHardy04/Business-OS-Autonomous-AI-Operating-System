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
    - `.opencode/BUILD_STATUS.md` (current build progress)
   - `.opencode/SESSION_CONTEXT.md` (last session state + key decisions)
   - `.opencode/BUILD_CHECKLIST.md` (build & bug fix checklists + known bug patterns)
   - `.opencode/PROJECT_RULES.md` (this file — rules + session-start rule)
   - `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` (🔴ACTIVE build pipeline — 136 items)
   - `memory/plans/MISSING_FEATURES_TODO.md` (🔴READ ONLY — pipeline 2, on hold until pipeline 1 is 100% done)
   - `memory/plans/MONTH1_BUILD_PLAN.md` (🔴READ ONLY — pipeline 3, on hold until pipeline 2 is 100% done)
   - `memory/ROADMAP_4MONTH.md` (4-month battle plan)
    - `memory/loops/LOOP.md` (loop config + phase routing)
    - `memory/loops/STATE.md` (current build state — what's done, what's next)
    - `memory/loops/loop-run-log.md` (append-only run history)
    - `memory/loops/loop-constraints.md` (10 binding safety rules)
    - `memory/loops/learnings.md` (captured knowledge from past builds)
    - `memory/loops/SKILL-MAP.md` (23 skill → phase auto-trigger mapping)
    - `memory/loops/DAILY-WORKFLOW.md` (your daily routine reference)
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

## 🔴 CRITICAL: `/wakeup jarvis` — BUILD LOOP COMMAND
**When Boss types any message starting with `/wakeup jarvis`, IMMEDIATELY execute the Agent Runtime Build Loop.**

### Trigger Detection
| Boss types | What it means | Action |
|---|---|---|
| `/wakeup jarvis today work` | L1 Triage | Read `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` only. Report done/remaining + next feature. NO building. Never read P2/P3 files. |
| `/wakeup jarvis today work build-next` | L2 Build 1 feature | From `AGENT_RUNTIME_BUILD_TODO.md` only. Triage → Plan → Build → Verify → Update. 1 feature. |
| `/wakeup jarvis today work build-5` | L2 Build up to 5 | From `AGENT_RUNTIME_BUILD_TODO.md` only. Loop up to 5 features in order. |
| `/wakeup jarvis today work build-10` | L2 Build up to 10 | From `AGENT_RUNTIME_BUILD_TODO.md` only. Loop up to 10 features in order. |

### 🔴 CRITICAL: Execution (every trigger) — RULES 11 & 12 ARE BINDING

**RULE 11:** ALL 6 phases MUST fire in order. No skipping, merging, or reordering.
**RULE 12:** EVERY "always" skill MUST be loaded via `skill("name")`. Conditional skills: load if condition is true OR ambiguous.

1. **Read** `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` — the SOLE source of truth
2. **Read** `memory/loops/LOOP.md` — loop config, phase routing, mandatory skill mapping
3. **Read** `memory/loops/loop-constraints.md` — ALL safety rules binding (Rules 11 & 12 highest priority)
4. **Read** `memory/loops/STATE.md` — current position, attempt count
5. **Execute ALL 6 phases in order — each phase fully completes before next starts:**

| Phase | Always (`skill("name")` — MANDATORY) | Conditional | Output |
|-------|---------------------------------------|-------------|--------|
| **1. Triage** | `skill("using-agent-skills")` + `skill("planning-and-task-breakdown")` + explain-system (built-in) | — | Triage report |
| **2. Plan** | `skill("context-engineering")` + `skill("spec-driven-development")` | `interview-me`/`idea-refine`/`doubt-driven-development` if needed | Approved plan |
| **3. Build** | `skill("test-driven-development")` + `skill("incremental-implementation")` + `skill("source-driven-development")` + `skill("code-simplification")` | Domain-specific per SKILL-MAP.md | Built + tested |
| **4. Verify** | `skill("code-review-and-quality")` + `skill("security-and-hardening")` | `debugging-and-error-recovery`/`doubt-driven-development` if needed | All pass |
| **5. Update** | `skill("documentation-and-adrs")` + `skill("git-workflow-and-versioning")` | `deprecation-and-migration` if needed | `[x]` in TODO |
| **6. Repeat** | `skill("context-engineering")` + context-save (gstack) | `ci-cd-and-automation` if needed | Ready for next |

6. **After each feature** — update STATE.md, append to loop-run-log.md
7. **3-attempt cap** — same feature fails 3 times → STOP, escalate to Boss
8. **P2/P3 files are NEVER read or referenced** during any command. They are invisible.

### IMPORTANT
- The loop ONLY runs when you type `/wakeup jarvis`. Never auto-triggers.
- If LOOP.md or STATE.md missing → inform Boss, do NOT guess.
- If a feature spec is unclear → ask Boss, do NOT guess.
- **ALL 12 rules in `loop-constraints.md` are absolute. Never violate. Rules 11 & 12 are HIGHEST PRIORITY.**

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

## 🔵 AUTO-SYNC TRIGGER — Every 10 features (no command needed)
After every feature build, count total `[x]` items in `memory/plans/AGENT_RUNTIME_BUILD_TODO.md`.
If count % 10 === 0, auto-sync these files:
- `.opencode/BUILD_STATUS.md`, `.opencode/BUILD_CHECKLIST.md`, `.opencode/SESSION_CONTEXT.md`
- `memory/loop-run-log.md`, `memory/PROJECT_MEMORY.md`
- `docs/ops/bug-fixing-todo.md`, `docs/ops/bug-fixing-log.md`
- **DO NOT touch** `memory/plans/MISSING_FEATURES_TODO.md` or `memory/plans/MONTH1_BUILD_PLAN.md` — separate build pipelines. Sync only after this file is 100% complete.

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
