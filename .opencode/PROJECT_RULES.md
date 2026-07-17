# PROJECT RULES — Loop Engineering (P1 Only)

> This file governs the Agent Runtime Build Loop. All other project rules live in `AGENTS.md`.

## 🔴 NON-NEGOTIABLE — Every Feature = Full 6-Phase Cycle

**Every feature must run the complete 6-phase cycle with all Always skills. No exceptions. No negotiation. Non-negotiable.**

---

## Commands

| You type | Action | Meaning |
|----------|--------|---------|
| `/wakeup jarvis today work` | **L1 Triage** — read `AGENT_RUNTIME_BUILD_TODO.md`, report done/remaining + next feature. No building. Never read P2/P3. | — |
| `/wakeup jarvis today work build-next` | **L2 Build 1** | 1 feature × full 6-phase cycle × every Always skill via `skill("name")` |
| `/wakeup jarvis today work build-5` | **L2 Build 5** | 5 features × full 6-phase cycle × every Always skill via `skill("name")` |
| `/wakeup jarvis today work build-10` | **L2 Build 10** | 10 features × full 6-phase cycle × every Always skill via `skill("name")` |

---

## Execution — 6 Phases Per Feature

Each feature = one full 6-phase cycle. Phase N+1 cannot start until Phase N completes.

| Phase | Always (`skill("name")`) | Conditional | Output |
|-------|--------------------------|-------------|--------|
| **1. Triage** | `using-agent-skills` + `planning-and-task-breakdown` + explain-system (built-in) | — | Triage report |
| **2. Plan** | `context-engineering` + `spec-driven-development` | `interview-me`, `idea-refine`, `doubt-driven-development` if needed | Approved plan (Boss gate) |
| **3. Build** | `test-driven-development` + `incremental-implementation` + `source-driven-development` + `code-simplification` | Domain-specific per SKILL-MAP.md | Built + tested |
| **4. Verify** | `code-review-and-quality` + `security-and-hardening` | `debugging-and-error-recovery` if tests fail | All pass |
| **5. Update** | `documentation-and-adrs` + `git-workflow-and-versioning` | `deprecation-and-migration` if needed | `[x]` in TODO |
| **6. Repeat** | `context-engineering` + context-save (gstack) | `ci-cd-and-automation` if needed | Ready for next |

---

## 🔴 MANDATORY SKILL LOAD — Every Base, Every Phase

**Every** "Always" skill listed in the 6-phase table above **must** load via `skill("name")` on every feature. No exceptions. No shortcuts. No "I already know what this skill says."

| Violation | Consequence |
|-----------|-------------|
| Skip a skill load | Rule violation — post-mortem required |
| Load skill but ignore its output | Rule violation — post-mortem required |
| Merge two phases | Rule violation — 3-attempt cap reset |
| Reorder phases | Rule violation — 3-attempt cap reset |

The Always column is not a suggestion. It is a **checklist that must 100% complete** before the phase is done.

---

## Safety Rules (from `loop-constraints.md`)

Rules 11 & 12 are **HIGHEST PRIORITY** — never skip, merge, or reorder phases:

- **Rule 11** — All 6 phases must fire in order. No skipping, merging, or reordering.
- **Rule 12** — Every "always" skill loaded via `skill("name")`. Conditional: load if condition is true OR ambiguous.

| # | Rule |
|---|------|
| 1 | Never delete code without approval (`git diff` checked every phase) |
| 2 | 3-attempt cap per feature — 3rd fail → STOP + post-mortem + escalate |
| 3 | Path denylist — no auto-edit on `.env`, `secrets/`, `auth/`, `payments/`, `migrations/` |
| 4 | Tests must pass 100% — zero regressions |
| 5 | One feature at a time — never skip ahead |
| 6 | STATE.md is source of truth — read before every phase, write after |
| 7 | Escalate on ambiguity — ask Boss, never guess |
| 8 | Report first, build second — L1 → L2 → L3 progression |
| 9 | Learnings persist — append to learnings.md after every build |
| 10 | Kill switch — `memory/loops/STOP` file aborts before next phase |

**Always read before execution:** `AGENT_RUNTIME_BUILD_TODO.md` + `LOOP.md` + `loop-constraints.md` + `STATE.md`.

---

## Auto-Sync (every 10 features)

When `[x]` count % 10 === 0, sync these files:
- `.opencode/BUILD_STATUS.md`, `.opencode/BUILD_CHECKLIST.md`, `.opencode/SESSION_CONTEXT.md`
- `memory/loop-run-log.md`, `memory/PROJECT_MEMORY.md`
- `docs/ops/bug-fixing-todo.md`, `docs/ops/bug-fixing-log.md`

**Never touch:** `MISSING_FEATURES_TODO.md` or `MONTH1_BUILD_PLAN.md` — separate pipelines.

---

## 🔴 CRITICAL ISOLATION — Single-File Focus

**Rule:** The loop reads, references, and builds from **one file only**: `memory/plans/AGENT_RUNTIME_BUILD_TODO.md`.

**Never read, reference, or build from:**
- `memory/plans/MISSING_FEATURES_TODO.md` — P2 file, off-limits
- `memory/plans/MONTH1_BUILD_PLAN.md` — P3 file, off-limits  
- `docs/ROADMAP_4MONTH.md` — P3 file, off-limits

**Transition:** Once `AGENT_RUNTIME_BUILD_TODO.md` hits **100% completion** (136/136), the loop automatically activates `MISSING_FEATURES_TODO.md` as the new single-file focus. Not before.

These files exist on disk. They are invisible to the loop — never opened, never quoted, never referenced in plans or decisions.
