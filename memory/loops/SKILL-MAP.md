# Loop Engineering — Skill Auto-Trigger Map

23 of 40 existing skills auto-trigger at specific loop phases.
Zero new skills needed. Just wire them in.

---

## LOOP FLOW WITH AUTO-TRIGGERED SKILLS

```
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 1: TRIAGE                                                  │
│                                                                  │
│  1. using-agent-skills        ← meta-router (mandatory every     │
│                                  session)                        │
│  2. planning-and-task-        ← break TODO item into ordered     │
│     breakdown                    verifiable tasks                │
│  3. explain-system            ← generate /explain for this       │
│                                  feature                         │
│                                                                  │
│  Output: "Next: #7 Agent Config — 3 sub-tasks identified"       │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 2: EXPLAIN → PLAN                                          │
│                                                                  │
│  1. context-engineering     ← optimize context for spec work     │
│  2. spec-driven-development ← 4-phase gated: spec → plan →      │
│                                tasks → implement                 │
│  3. interview-me            ← IF spec unclear, extract what      │
│                                you actually want                 │
│  4. idea-refine             ← IF feature concept is vague,       │
│                                sharpen it first                  │
│  5. doubt-driven-           ← adversarial review of the plan     │
│     development                before building                   │
│                                                                  │
│  Gate: Boss approves plan before moving to phase 3              │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 3: BUILD                                                   │
│                                                                  │
│  ALWAYS TRIGGER (every build):                                   │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │ test-driven-development  ← write failing test → make    │     │
│  │                            pass → refactor               │     │
│  │ incremental-implementation ← deliver in thin vertical   │     │
│  │                            slices, one piece at a time  │     │
│  │ source-driven-development ← ground in official docs     │     │
│  │ code-simplification      ← simplify as you go           │     │
│  └─────────────────────────────────────────────────────────┘     │
│                                                                  │
│  CONDITIONAL (based on feature type):                            │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │ agents-sdk           IF agent/Workers feature            │     │
│  │ cloudflare           IF Cloudflare feature               │     │
│  │ durable-objects      IF stateful coordination            │     │
│  │ workers-best-        IF Workers performance matters      │     │
│  │   practices                                              │     │
│  │ frontend-ui-eng      IF UI component                     │     │
│  │ ui-ux-pro-max        IF new page/design system           │     │
│  │ cloudflare-email     IF email feature                    │     │
│  │ turnstile-spin       IF bot protection                   │     │
│  │ sandbox-sdk          IF sandboxed execution              │     │
│  └─────────────────────────────────────────────────────────┘     │
│                                                                  │
│  Safety: guard/careful  ← blocks destructive ops                │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 4: VERIFY                                                  │
│                                                                  │
│  1. code-review-and-      ← multi-axis: correctness,             │
│     quality                   readability, architecture,         │
│                               security, performance              │
│  2. security-and-hardening ← OWASP, input validation,            │
│                               least privilege, threat modeling   │
│  3. debugging-and-error-   ← IF tests fail: systematic           │
│     recovery                   root-cause triage                 │
│  4. doubt-driven-          ← fresh-context adversarial review    │
│     development               of the finished code               │
│  5. browser-testing-with-   ← IF frontend: real browser QA      │
│     devtools                                                      │
│  6. web-perf               ← IF performance-critical            │
│  7. observability-and-     ← Are we logging, tracing,           │
│     instrumentation            alerting properly?                │
│  8. performance-optimization ← IF perf regression               │
│                                                                  │
│  Gate: All checks pass or 3-attempt cap → escalate              │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 5: UPDATE                                                  │
│                                                                  │
│  1. documentation-and-adrs ← record architectural decisions      │
│  2. git-workflow-and-      ← version bump, changelog, commit    │
│     versioning                                                   │
│  3. deprecation-and-       ← IF anything was deprecated          │
│     migration                                                     │
│  4. shipping-and-launch    ← pre-launch checklist update         │
│                                                                  │
│  Output: BUILD_STATUS.md ✓, loop-run-log.md ✓                   │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│ PHASE 6: REPEAT (or SHIP)                                        │
│                                                                  │
│  1. shipping-and-launch    ← IF all 10 done: launch checklist    │
│  2. deprecation-and-       ← IF migration needed                 │
│     migration                                                     │
│  3. ci-cd-and-automation   ← IF new tests need CI integration   │
│  4. context-engineering    ← optimize context for next feature   │
│  5. context-save           ← save progress for next session      │
│                                                                  │
│  Loop back to Phase 1, or STOP if 10 features done / token cap  │
└──────────────────────────────────────────────────────────────────┘
```

---

## SKILL MAP BY PHASE (Quick Reference Table)

| Phase | Always Trigger | Conditional | Safety Gate |
|-------|---------------|-------------|-------------|
| **1. Triage** | `using-agent-skills`, `planning-and-task-breakdown`, `explain-system` | — | — |
| **2. Plan** | `context-engineering`, `spec-driven-development` | `interview-me`, `idea-refine`, `doubt-driven-development` | Approve before build |
| **3. Build** | `test-driven-development`, `incremental-implementation`, `source-driven-development`, `code-simplification` | agents-sdk, cloudflare, durable-objects, workers-best-practices, frontend-ui-eng, ui-ux-pro-max, cloudflare-email, turnstile-spin, sandbox-sdk | `guard` / `careful` |
| **4. Verify** | `code-review-and-quality`, `security-and-hardening` | `debugging-and-error-recovery`, `doubt-driven-development`, `browser-testing-with-devtools`, `web-perf`, `observability-and-instrumentation`, `performance-optimization` | 3-attempt cap |
| **5. Update** | `documentation-and-adrs`, `git-workflow-and-versioning` | `deprecation-and-migration`, `shipping-and-launch` | — |
| **6. Repeat** | `context-engineering`, `context-save` | `shipping-and-launch`, `deprecation-and-migration`, `ci-cd-and-automation` | Token cap |

---

## SKILLS NOT IN THE LOOP (17 of 40)

These stay manual / on-demand — NOT auto-triggered:

| Skill | Why Not in Loop |
|-------|----------------|
| `benchmark` | On-demand perf testing, not per-build |
| `benchmark-models` | Model comparison, not build-related |
| `canary` | Post-deploy monitoring, happens after loop |
| `codex` | Optional second opinion, add as /codex command |
| `gstack` | Low-level browser tool, called by other skills |
| `investigate` | Same as debugging-and-error-recovery (duplicate) |
| `project-memory-init` | Already done, infra is set up |
| `retro` / `gstack-openclaw-retro` | Weekly cadence, not per-build |
| `knowledge` / `learn` | Cross-session, not per-phase |
| `make-pdf` | Content generation, not build |
| `marketing-intelligence` | Marketing/sales, not engineering |
| `office-hours` | Brainstorming, not build |
| `customize-opencode` | OSS tool config, not project |
| `gstack-openclaw-ceo-review` | Overlaps with doubt-driven-dev |
| `gstack-openclaw-office-hours` | Overlaps with office-hours |
| `gstack-upgrade` | Tool maintenance |
| `hackernews-frontpage` | Not relevant |
| `scrape` / `skillify` | Data extraction, not build |
| `setup-deploy` / `setup-browser-cookies` / `setup-gbrain` | One-time setup |
| `sync-gbrain` | Knowledge sync, async |
| `unfreeze` / `freeze` | Manual guards |
| `land-and-deploy` / `landing-report` / `ship` | Post-loop actions |
| `design-consultation` / `design-html` / `design-review` / `design-shotgun` / `plan-design-review` / `plan-devex-review` / `plan-tune` / `devex-review` / `qa-only` | Overlapped by frontend-ui-eng + code-review-and-quality + security |
| `research` / `research-*` | Deep research, on-demand |
| `document-generate` / `document-release` | Overlapped by documentation-and-adrs |

---

## WHAT THE ORCHESTRATOR DOES (simplified)

```
On each build cycle:

1. Read STATE.md (current feature #, attempt count)
2. Check STOP file (abort if present)
3. Check token budget cap
4. Check 3-attempt cap
5. Execute Phase 1 → load using-agent-skills → triage
6. Execute Phase N → auto-trigger mapped skills
7. Write STATE.md
8. Return to step 1 (or stop)
```

The orchestrator is a **router**, not a skill itself. It reads the phase-to-skill mapping table above and calls each skill in sequence.
