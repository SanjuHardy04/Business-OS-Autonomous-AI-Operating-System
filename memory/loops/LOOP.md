# LOOP.md — Agent Runtime Auto-Build Loop

> **Purpose:** Auto-build `MISSING_FEATURES_TODO.md` features one at a time, in order, with full tests, edge cases, security, and zero unapproved changes.
> **SINGLE FILE SCOPE:** This loop operates ONLY on `memory/plans/MISSING_FEATURES_TODO.md`. `MONTH1_BUILD_PLAN.md` is never read, referenced, or built from. It is invisible to this loop.

---

## LOOP IDENTITY

| Field | Value |
|---|---|
| Loop Name | `missing-features-build-loop` |
| Target File | `memory/plans/MISSING_FEATURES_TODO.md` |
| Total Features | 156 systems across 15 phases |
| Current Phase | Phase 3 — Operations (2/11 shipped) |
| Progress | **40/156 total (25.6%)** — AGENT RUNTIME ✅ archived. MISSING FEATURES is ACTIVE build. |
| Next Item | **#21.1 — Cron Scheduler & Job Definitions** (Phase 3) |

---

## TRIGGER

| Trigger | Command | Action |
|---|---|---|
| Manual | `/wakeup jarvis today work` | L1 triage: read `MISSING_FEATURES_TODO.md`, report status, show next feature. NO building. |
| Manual | `/wakeup jarvis today work build-next` | L2 assisted: build 1 feature from `MISSING_FEATURES_TODO.md`, verify, update |
| Manual | `/wakeup jarvis today work build-5` | Build up to 5 features in sequence from `MISSING_FEATURES_TODO.md` |
| Manual | `/wakeup jarvis today work build-10` | Build up to 10 features in sequence from `MISSING_FEATURES_TODO.md` |

Loop does NOT auto-trigger on cron. Only runs on your command.

---

## 🔴 EXECUTION (every trigger) — 6-PHASE WORKFLOW IS MANDATORY

**RULE 11 (loop-constraints.md) applies.** All 6 phases MUST fire in order. No skipping. No merging. No reordering.

1. Read `memory/plans/MISSING_FEATURES_TODO.md` — SOLE data source
2. Read `memory/loops/STATE.md` — current position, attempt count
3. Check `memory/loops/STOP` — abort if present
4. Read `memory/loops/loop-constraints.md` — ALL rules are binding (esp. Rules 11 & 12)
5. **Execute ALL 6 phases in order — phase N cannot start until phase N-1 fully completes:**

| Phase | Always Skills (`skill("name")` — MANDATORY) | Conditional Skills | Output |
|-------|---------------------------------------------|-------------------|--------|
| **1. Triage** | `skill("using-agent-skills")` + `skill("planning-and-task-breakdown")` + `explain-system` (built-in) | — | Triage report to Boss ✅ |
| **2. Plan** | `skill("context-engineering")` + `skill("spec-driven-development")` | `skill("interview-me")` if spec unclear, `skill("idea-refine")` if vague, `skill("doubt-driven-development")` for adversarial review | Approved plan ✅ |
| **3. Build** | `skill("test-driven-development")` + `skill("incremental-implementation")` + `skill("source-driven-development")` + `skill("code-simplification")` | `skill("api-and-interface-design")` if API boundary, `skill("frontend-ui-engineering")` if UI, domain-specific per SKILL-MAP.md | Built + tested ✅ |
| **4. Verify** | `skill("code-review-and-quality")` + `skill("security-and-hardening")` | `skill("debugging-and-error-recovery")` if tests fail, `skill("doubt-driven-development")` for adversarial review | All checks pass ✅ |
| **5. Update** | `skill("documentation-and-adrs")` + `skill("git-workflow-and-versioning")` | `skill("deprecation-and-migration")` if deprecated | `[x]` marked, STATE.md updated ✅ |
| **6. Repeat** | `skill("context-engineering")` + context-save (gstack built-in) | `skill("ci-cd-and-automation")` if new CI needed | Ready for next feature ✅ |

6. After each feature: append to `memory/loops/loop-run-log.md`
7. **3-attempt cap** — same feature fails 3x → STOP, escalate to Boss
8. **P3 files are NEVER accessed.** Zero references.

---

## 🔴🔴🔴 ENFORCEMENT: ONE FEATURE = ONE FULL 6-PHASE CYCLE 🔴🔴🔴

**`build-10` means: run the 6-phase cycle 10 times sequentially — NOT batch-build-then-test.**

```
build-10 CORRECT EXECUTION:
┌─────────────────────────────────────────────────────────────┐
│ FEATURE #12                                                   │
│   Phase 1: Triage   → Phase 2: Plan (Boss approve)          │
│   Phase 3: Build    → Phase 4: Verify (run ALL tests)       │
│   Phase 5: Update   → Phase 6: Repeat                       │
│   ✅ Log entry, tests pass, [x] marked                        │
└────────────────────────────┬────────────────────────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────┐
│ FEATURE #13                                                   │
│   Phase 1: Triage   → Phase 2: Plan (Boss approve)          │
│   Phase 3: Build    → Phase 4: Verify (run ALL tests)       │
│   Phase 5: Update   → Phase 6: Repeat                       │
│   ✅ Log entry, tests pass, [x] marked                        │
└────────────────────────────┬────────────────────────────────┘
                             ▼
                         ... × 8 more ...
                             ▼
                        STOP at 10
```

**❌ FORBIDDEN (what happened in sessions 3+):**
- Build #12 + #13 + ... + #21 all in Phase 3
- Then run tests once at the end
- Then mark all [x] at once

**✅ MANDATORY CHECKPOINT before starting next feature:**
```
[ ] Phase 4 Verify COMPLETE for Feature #N
[ ] ALL tests pass (100%, zero regressions)
[ ] Phase 5 Update COMPLETE — [x] marked in TODO, STATE.md updated
[ ] loop-run-log.md appended
[ ] ONLY THEN → Phase 1 for Feature #N+1
```

If ANY test fails in Phase 4 → `skill("debugging-and-error-recovery")` fires → fix → re-verify → ONLY then proceed.

---

## 🔴 SAFETY RULES (from loop-constraints.md)

| # | Rule | Summary | Priority |
|---|---|---|---|
| **11** | **6-Phase Workflow Inviolate** | ALL 6 phases MUST fire in order. No skipping, merging, or reordering. Rule 11 in loop-constraints.md is **HIGHEST PRIORITY**. | **HIGHEST** |
| **12** | **Every Skill via skill("name")** | Every always-skill loaded via `skill("name")`. Conditional skills: load if condition is true OR ambiguous. Rule 12. | **HIGHEST** |
| 1 | Never delete code | `git diff` checked every phase | High |
| 2 | 3-attempt cap | Max 3 retries per feature | High |
| 3 | Path denylist | Never auto-edit secrets, auth, payments, migrations | High |
| 4 | Tests must pass 100% | Zero regressions | High |
| 5 | One feature at a time | Never skip ahead | High |
| 6 | State file is source of truth | Read/write STATE.md every phase | High |
| 7 | Escalate on ambiguity | Ask Boss, never guess | High |
| 8 | Report first, build second | L1 → L2 → L3 progression | Medium |
| 9 | Learnings persist | Append to learnings.md after every build | Medium |
| 10 | Kill switch | `memory/loops/STOP` to abort | High |

---

## ACTIVE PROGRESS — MISSING FEATURES BUILD

**Phase 3 — Operations (2/11 shipped):**
- [x] #21 — Kill Switch System
- [x] #24 — Financial Safety (FinOps Controls)
- [ ] #21.1 — Cron Scheduler & Job Definitions ← **NEXT**
- [ ] #21.2 — Agent Loop Workers
- [ ] #21.3 — 24/7 Automation Integration Tests
- [ ] #21.4 — schedules.json
- [ ] #22 — Communications Hub (AI Inbox)
- [ ] #23 — Task & Project Management
- [ ] #25 — Unit Economics Engine
- [ ] #26 — Devil's Advocate System
- [ ] #27 — Irreversible Action Guard
- [ ] #28 — Founder Insurance
- [ ] #29 — Founder Absence Mode
- [ ] #30 — Acquisition Readiness
- [ ] #31 — Data Portability & Export
- [ ] #135 — Multi-Channel Messaging Gateway
