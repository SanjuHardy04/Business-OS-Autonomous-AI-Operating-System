# 🏗️ BLUEPRINT — Agent Runtime Auto-Build Loop

> **What this is:** A loop engineering system that **automatically builds your AGENT_RUNTIME TODO list** — one feature at a time, in order, with full tests, edge cases, security, and zero unapproved changes.

---

## 🎯 THE ONE-LINE GOAL

When you say `/wakeup jarvis today work`, this loop reads `AGENT_RUNTIME_BUILD_TODO.md`, finds what's completed, picks the next unbuilt feature, **explains it**, **builds it with all tests**, **verifies nothing broke**, and **repeats for up to 10 features** — all without you approving every step.

---

## 🧩 THE PROBLEM IT SOLVES

| Without This Loop | The Consequence | How This Loop Fixes It |
|---|---|---|
| You manually tell me "build #7 next" | You spend 30s every time → adds up over 136 features | Loop reads TODO file, picks next automatically |
| I build a feature, you wonder if tests pass | You manually check test output | Verifier runs tests + reports pass/fail automatically |
| I might accidentally delete something | You have to diff-review everything | Guard checks `git diff` — blocks any deletion without approval |
| You forget to update BUILD_STATUS.md | Tracking gets stale after 2 builds | Loop auto-updates all memory files after every feature |
| You don't know which feature is next | You read TODO file to figure it out | Loop reports: "7/11 DONE. Next: #7 Agent Config" |
| Building 10 features manually takes all day | You have to check each one | Loop chains 10 features automatically, 1 by 1 |

---

## 🔄 HOW IT WORKS (The Flow)

```
┌──────────────────────────────────────────────────────────────┐
│                   TRIGGER                                      │
│   /wakeup jarvis today work  (manual)                          │
│   OR scheduled cron  (automatic)                               │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 1: TRIAGE                                               │
│                                                               │
│ Auto-fires these skills:                                      │
│  ├─ using-agent-skills         ← meta-router (mandatory)      │
│  ├─ planning-and-task-breakdown ← break TODO into tasks       │
│  └─ explain-system             ← generate /explain for this   │
│                                 feature                       │
│                                                               │
│ Output: "#N/136 DONE. Next: #M Feature Name — 3 sub-tasks"   │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 2: EXPLAIN → PLAN                                       │
│                                                               │
│ Auto-fires these skills:                                      │
│  ├─ context-engineering        ← optimize context             │
│  ├─ spec-driven-development    ← 4-phase gated: spec → plan  │
│  │                               → tasks → implement          │
│  ├─ interview-me               ← IF spec unclear              │
│  ├─ idea-refine                ← IF feature concept is vague  │
│  └─ doubt-driven-development   ← adversarial review before    │
│                                  building                     │
│                                                               │
│ Gate: Boss approves plan before phase 3                       │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 3: BUILD                                                │
│                                                               │
│ ALWAYS auto-fire:                                             │
│  ├─ test-driven-development     ← red-green-refactor         │
│  ├─ incremental-implementation  ← thin vertical slices       │
│  ├─ source-driven-development   ← ground in official docs    │
│  └─ code-simplification         ← simplify as you go         │
│                                                               │
│ CONDITIONAL (based on feature type):                          │
│  ├─ agents-sdk                  IF agent/Workers feature      │
│  ├─ cloudflare                  IF Cloudflare feature         │
│  ├─ durable-objects             IF stateful coordination      │
│  ├─ workers-best-practices      IF Workers perf matters       │
│  ├─ frontend-ui-engineering     IF UI component               │
│  ├─ ui-ux-pro-max               IF new page/design system     │
│  ├─ cloudflare-email-service    IF email feature              │
│  ├─ turnstile-spin              IF bot protection             │
│  └─ sandbox-sdk                 IF sandboxed execution        │
│                                                               │
│ Safety: guard / careful active throughout                     │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 4: VERIFY                                               │
│                                                               │
│ Auto-fires these skills:                                      │
│  ├─ code-review-and-quality     ← multi-axis review          │
│  ├─ security-and-hardening      ← OWASP, input validation    │
│  ├─ debugging-and-error-recovery← IF tests fail, triage      │
│  ├─ doubt-driven-development    ← fresh adversarial review   │
│  ├─ browser-testing-with-devtools IF frontend                │
│  ├─ web-perf                    IF performance-critical      │
│  ├─ observability-and-instrumentation  ← production check    │
│  └─ performance-optimization    IF perf regression           │
│                                                               │
│ Check: git diff — any deletion = blocks, escalates to Boss   │
│ Gate: All pass or 3-attempt cap → escalate                    │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 5: UPDATE                                               │
│                                                               │
│ Auto-fires these skills:                                      │
│  ├─ documentation-and-adrs     ← record architectural        │
│  │                               decisions                   │
│  ├─ git-workflow-and-versioning ← version bump, changelog    │
│  ├─ deprecation-and-migration   IF anything deprecated       │
│  └─ shipping-and-launch         ← pre-launch checklist       │
│                                                               │
│ Manual writes: [x] in TODO, BUILD_STATUS.md, STATE.md,        │
│                loop-run-log.md, learnings.md                  │
└─────────────────┬────────────────────────────────────────────┘
                  │
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ PHASE 6: REPEAT (or SHIP)                                     │
│                                                               │
│ Auto-fires these skills:                                      │
│  ├─ context-engineering        ← optimize for next feature   │
│  ├─ context-save               ← save progress               │
│  ├─ ci-cd-and-automation       IF new tests need CI          │
│  ├─ shipping-and-launch        IF all 10 done                │
│  └─ deprecation-and-migration  IF migration needed           │
│                                                               │
│ Loop back to Phase 1, or STOP if:                             │
│  • 10 features done                                           │
│  • Token budget >80%                                          │
│  • Same feature failed 3×                                     │
│  • STOP file present (touch memory/loops/STOP to kill)        │
└──────────────────────────────────────────────────────────────┘
```

---

## 🧱 FILES TO CREATE

```
memory/loops/
├── BLUEPRINT.md           ← This file
├── LOOP.md                ← Loop config + phase routing table
├── STATE.md               ← Current build state (feature #, attempts)
├── loop-budget.md         ← Token budget per run
├── loop-run-log.md        ← Append-only history
├── loop-constraints.md    ← Safety rules: deletion guard, attempt cap
├── learnings.md           ← Captured knowledge per build
├── token-accounting.md    ← Actual cost tracking (self-calibrating)
└── STOP                   ← Kill switch (touch file to abort)
```

**Total: 8 files.** Zero new skills needed.

---

## 🛡️ SAFETY RULES

| Rule | What it does |
|---|---|
| **Never delete code without approval** | Phase 4 checks `git diff` — any deletion = escalate to Boss |
| **3 attempt cap** | Max 3 retries per feature. 3rd fail → STOP, report to Boss |
| **Path denylist** | Never auto-edit: `.env`, `secrets/`, `auth/`, `payments/`, `migrations/` |
| **Tests must pass 100%** | New + existing tests. Zero regressions. |
| **One feature at a time** | Never builds 2 features simultaneously |
| **STOP file kill switch** | Touch `memory/loops/STOP` → loop checks before every phase |
| **Escalation on ambiguity** | If feature spec isn't clear → ask Boss, don't guess |
| **State file is source of truth** | Every run reads STATE.md first, writes at end |
| **Learnings accumulate** | After each build, append to learnings.md |

---

## 📈 READINESS LEVELS

| Level | What Happens | When |
|---|---|---|
| **L1 — Report** 📋 | Triage only: read TODO, report status, show next feature. No building. | First run |
| **L2 — Assisted** 🔧 | Build + verify. I build, I show you the result. You approve before any merge. | After L1 approved |
| **L3 — Unattended** 🤖 | Full auto: triage → build → verify → update → repeat. Only pinged for failures. | After 5 successful L2 builds |

---

## 💰 TOKEN BUDGET (Self-Calibrating)

| Phase | Est. Tokens | Notes |
|---|---|---|
| Triage | ~2k | Fast — read TODO + count |
| Plan | ~15k | /explain + spec |
| Build | ~200k–500k | Full impl + tests |
| Verify | ~30k | Tests, diff, security |
| Update | ~5k | Write files |
| **Per feature** | **~300k–550k** | |
| **Per session (10 features)** | **~5M max** | Stop at budget cap |

Actuals tracked in `token-accounting.md`. Estimates self-calibrate after 5 builds.

---

## 🚀 COMMANDS

```
/wakeup jarvis today work        → L1 triage + report
/wakeup jarvis today work build-next  → Build 1 feature (L2)
/wakeup jarvis today work build-5     → Build 5 features in order
/wakeup jarvis today work build-10    → Build up to 10 features
```

---

## ⏸️ WHEN TO PAUSE / KILL

| Condition | Action |
|---|---|
| Token budget >80% | Pause all builds, report-only |
| Same feature failed 3× | Escalate to Boss, do not retry |
| `touch memory/loops/STOP` | Kill switch — loop aborts before next phase |
| Production incident in progress | Pause all builds immediately |
| Breaking schema migration | Wait until migration is verified |

---

## ✅ APPROVAL CHECKLIST

- [ ] Boss reads and approves this blueprint
- [ ] 8 files created in `memory/loops/`
- [ ] L1 triage test run (report only, verify nothing breaks)
- [ ] L2 test build on #7 Agent Config (smallest feature)
- [ ] All safety rules verified (deletion guard, attempt cap, denylist)
- [ ] loop-run-log.md has first entry

---

**Boss, this is the final blueprint.** Key difference from what I originally proposed:

- **Was:** 11 files, 4 custom skills
- **Now:** 8 files, 0 new skills — the loop auto-fires **23 existing skills** at the right phases

You type `/wakeup jarvis today work build-next` once and I automatically triage → plan → build (calling the right domain skill) → verify (full test + security + diff guard) → update tracking → repeat. Nothing removed without approval. 3 fails = stop. Kill switch via `touch STOP`.

**Approve this and I'll build all 8 files for real.**
