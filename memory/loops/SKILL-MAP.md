# 🔴 Loop Engineering — Skill Auto-Trigger Map — MANDATORY ENFORCEMENT

> **24 skills installed. RULE 12 (loop-constraints.md) APPLIES: Every skill listed below MUST be loaded via `skill("name")` every phase.**
> "Always" skills are **MANDATORY** — no exceptions, no shortcuts, no "I already know this".
> Conditional skills: evaluate the condition truthfully. If condition is true OR ambiguous → `skill("name")`. 
> Only skip if the condition is **definitively false with proof**.
> **You do NOT implement a skill's job. You call the skill. The skill does its job.**
> Violating this is choosing ignorance over expertise. Stop doing that.

---

## LOOP FLOW WITH AUTO-TRIGGERED SKILLS

```
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 1: TRIAGE                                                  │
│                                                                  │
│  SKILLS (always):                                                │
│  1. using-agent-skills              .agents/skills/using-agent-  │
│     (meta-router, mandatory           skills/SKILL.md            │
│      every session)                                              │
│  2. planning-and-task-breakdown      .agents/skills/planning-    │
│                                       and-task-breakdown/        │
│                                       SKILL.md                   │
│  3. explain-system                  system prompt (built-in)    │
│                                                                  │
│  Output: "Next: #7 Agent Config — 3 sub-tasks identified"       │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 2: EXPLAIN → PLAN                                          │
│                                                                  │
│  SKILLS (always):                                                │
│  1. context-engineering              .agents/skills/context-     │
│                                       engineering/SKILL.md       │
│  2. spec-driven-development          .agents/skills/spec-driven- │
│                                       development/SKILL.md       │
│                                                                  │
│  SKILLS (conditional):                                           │
│  - interview-me                      .agents/skills/interview-  │
│    (if spec unclear)                  me/SKILL.md                 │
│  - idea-refine                       .agents/skills/idea-       │
│    (if feature concept is vague)      refine/SKILL.md            │
│  - doubt-driven-development          .agents/skills/doubt-      │
│    (adversarial review before build)  driven-development/        │
│                                       SKILL.md                   │
│                                                                  │
│  Gate: Boss approves plan before moving to phase 3              │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 3: BUILD                                                   │
│                                                                  │
│  ALWAYS TRIGGER:                                                 │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │ test-driven-development     .agents/skills/test-driven- │     │
│  │                              development/SKILL.md        │     │
│  │ incremental-implementation  .agents/skills/incremental- │     │
│  │                              implementation/SKILL.md     │     │
│  │ source-driven-development   .agents/skills/source-      │     │
│  │                              driven-development/         │     │
│  │                              SKILL.md                    │     │
│  │ code-simplification         .agents/skills/code-        │     │
│  │                              simplification/SKILL.md     │     │
│  └─────────────────────────────────────────────────────────┘     │
│                                                                  │
│  CONDITIONAL (based on feature type):                            │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │ agents-sdk                  IF agent/Workers feature     │     │
│  │ cloudflare                  IF Cloudflare feature        │     │
│  │ durable-objects             IF stateful coordination    │     │
│  │ workers-best-practices      IF Workers perf matters     │     │
│  │ frontend-ui-engineering     .agents/skills/frontend-    │     │
│  │                               ui-engineering/SKILL.md    │     │
│  │                               IF new UI component        │     │
│  │ api-and-interface-design    .agents/skills/api-and-     │     │
│  │                               interface-design/          │     │
│  │                               SKILL.md                   │     │
│  │                               IF API design              │     │
│  │ ui-ux-pro-max               system prompt skill         │     │
│  │                               IF new page/design system  │     │
│  │ cloudflare-email-service    system prompt skill         │     │
│  │                               IF email feature           │     │
│  │ turnstile-spin              system prompt skill         │     │
│  │                               IF bot protection          │     │
│  │ sandbox-sdk                 system prompt skill         │     │
│  │                               IF sandboxed execution     │     │
│  └─────────────────────────────────────────────────────────┘     │
│                                                                  │
│  Safety: guard/careful  ← blocks destructive ops                │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 4: VERIFY                                                  │
│                                                                  │
│  ALWAYS TRIGGER:                                                 │
│  1. code-review-and-quality          .agents/skills/code-       │
│                                       review-and-quality/        │
│                                       SKILL.md                   │
│  2. security-and-hardening           .agents/skills/security-   │
│                                       and-hardening/SKILL.md     │
│                                                                  │
│  CONDITIONAL:                                                    │
│  - debugging-and-error-recovery      .agents/skills/debugging-  │
│    (IF tests fail)                    and-error-recovery/        │
│                                       SKILL.md                   │
│  - doubt-driven-development          .agents/skills/doubt-      │
│    (fresh-context adversarial         driven-development/        │
│     review of finished code)          SKILL.md                   │
│  - browser-testing-with-devtools     .agents/skills/browser-    │
│    (IF frontend)                      testing-with-devtools/     │
│                                       SKILL.md                   │
│  - web-perf                          system prompt (built-in)   │
│    (IF performance-critical)                                     │
│  - observability-and-                .agents/skills/            │
│    instrumentation                    observability-and-         │
│    (logging, tracing, alerting?)      instrumentation/SKILL.md   │
│  - performance-optimization          .agents/skills/            │
│    (IF perf regression)              performance-optimization/   │
│                                       SKILL.md                   │
│                                                                  │
│  Gate: All checks pass or 3-attempt cap → escalate              │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 5: UPDATE                                                  │
│                                                                  │
│  ALWAYS TRIGGER:                                                 │
│  1. documentation-and-adrs           .agents/skills/            │
│                                       documentation-and-adrs/    │
│                                       SKILL.md                   │
│  2. git-workflow-and-versioning      .agents/skills/git-        │
│                                       workflow-and-versioning/   │
│                                       SKILL.md                   │
│                                                                  │
│  CONDITIONAL:                                                    │
│  - deprecation-and-migration         .agents/skills/            │
│    (IF anything deprecated)          deprecation-and-migration/  │
│                                       SKILL.md                   │
│  - shipping-and-launch               .agents/skills/            │
│    (pre-launch checklist)            shipping-and-launch/        │
│                                       SKILL.md                   │
│                                                                  │
│  Output: BUILD_STATUS.md ✓, loop-run-log.md ✓                   │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 6: REPEAT (or SHIP)                                        │
│                                                                  │
│  ALWAYS TRIGGER:                                                 │
│  1. context-engineering              .agents/skills/context-    │
│                                       engineering/SKILL.md       │
│  2. context-save                     gstack skill (built-in)     │
│                                                                  │
│  CONDITIONAL:                                                    │
│  - ci-cd-and-automation              .agents/skills/ci-cd-     │
│    (IF new tests need CI)            and-automation/SKILL.md     │
│  - shipping-and-launch               .agents/skills/            │
│    (IF all 10 done)                  shipping-and-launch/        │
│                                       SKILL.md                   │
│  - deprecation-and-migration         .agents/skills/            │
│    (IF migration needed)             deprecation-and-migration/  │
│                                       SKILL.md                   │
│                                                                  │
│  Loop back to Phase 1, or STOP if 10 features / token cap       │
└──────────────────────────────────────────────────────────────────┘
```

---

## SKILL MAP BY PHASE (Quick Reference Table)

| Phase | Always Trigger | Path | Conditional | Safety |
|-------|---------------|------|-------------|--------|
| **1. Triage** | `using-agent-skills`, `planning-and-task-breakdown` | `.agents/skills/` | `explain-system` (built-in) | — |
| **2. Plan** | `context-engineering`, `spec-driven-development` | `.agents/skills/` | `interview-me`, `idea-refine`, `doubt-driven-development` | Approve before build |
| **3. Build** | `test-driven-development`, `incremental-implementation`, `source-driven-development`, `code-simplification` | `.agents/skills/` | `frontend-ui-engineering`, `api-and-interface-design`, agents-sdk, cloudflare, durable-objects, workers-best-practices, ui-ux-pro-max, cloudflare-email, turnstile-spin, sandbox-sdk | `guard` / `careful` |
| **4. Verify** | `code-review-and-quality`, `security-and-hardening` | `.agents/skills/` | `debugging-and-error-recovery`, `doubt-driven-development`, `browser-testing-with-devtools`, `web-perf`, `observability-and-instrumentation`, `performance-optimization` | 3-attempt cap |
| **5. Update** | `documentation-and-adrs`, `git-workflow-and-versioning` | `.agents/skills/` | `deprecation-and-migration`, `shipping-and-launch` | — |
| **6. Repeat** | `context-engineering`, `context-save` (gstack) | `.agents/skills/` | `ci-cd-and-automation`, `shipping-and-launch`, `deprecation-and-migration` | Token cap |

All 24 installed skills live under `.agents/skills/<name>/SKILL.md`. Skills not in this list (`cloudflare`, `agents-sdk`, etc.) are system-prompt built-in skills loaded via `skill("name")`.

---

## SKILLS NOT IN THE LOOP (system-prompt only / on-demand)

These stay manual — NOT auto-triggered by the loop:

| Skill | Why Not in Loop |
|-------|----------------|
| `benchmark` | On-demand perf testing |
| `benchmark-models` | Model comparison |
| `canary` | Post-deploy monitoring |
| `codex` | Optional second opinion |
| `gstack` | Low-level browser tool, called by other skills |
| `investigate` | Same as debugging-and-error-recovery |
| `project-memory-init` | Already done |
| `retro` / `gstack-openclaw-retro` | Weekly cadence |
| `learn` | Cross-session |
| `make-pdf` | Content generation |
| `marketing-intelligence` | Marketing/sales |
| `office-hours` | Brainstorming |
| `customize-opencode` | OSS tool config |
| `plan-ceo-review`, `plan-eng-review`, etc. | Planning skills overlap with phase 2 |
| `design-*` | Overlapped by frontend-ui-engineering |
| `research-*` | Deep research, on-demand |
| `scrape` / `skillify` | Data extraction |
| `land-and-deploy` / `ship` | Post-loop actions |

---

## WHAT THE ORCHESTRATOR DOES

```
On each build cycle:

1. Read STATE.md (current feature #, attempt count)
2. Check STOP file (abort if present)
3. Check token budget cap
4. Check 3-attempt cap
5. Execute Phase 1 → load using-agent-skills → triage
6. Execute Phase N → auto-trigger mapped skills from .agents/skills/
7. Write STATE.md
8. Return to step 1 (or stop)
```

The orchestrator is a **router**, not a skill itself. It reads the phase-to-skill mapping table and calls each skill in sequence from `.agents/skills/<name>/SKILL.md`.
