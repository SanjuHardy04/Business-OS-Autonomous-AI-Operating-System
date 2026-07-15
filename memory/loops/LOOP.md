# LOOP.md — Agent Runtime Auto-Build Loop

> **Purpose:** Auto-build `AGENT_RUNTIME_BUILD_TODO.md` features one at a time, in order, with full tests, edge cases, security, and zero unapproved changes.
> **SINGLE FILE SCOPE:** This loop operates ONLY on `memory/plans/AGENT_RUNTIME_BUILD_TODO.md`. P2 (`MISSING_FEATURES_TODO.md`) and P3 (`MONTH1_BUILD_PLAN.md`) are never read, referenced, or built from. They are invisible to this loop.

---

## LOOP IDENTITY

| Field | Value |
|---|---|
| Loop Name | `agent-runtime-build-loop` |
| Target File | `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` |
| Total Features | 136 (P0-P5 + G1-G10 + M1-M8 + K1-K7 + S1-S10) |
| Current Phase | P0 (items #1-#11) |
| Progress | 10/11 DONE (P0), 10/136 total |
| Next Item | #11 Agent Queue System |

---

## TRIGGER

| Trigger | Command | Action |
|---|---|---|
| Manual | `/wakeup jarvis today work` | L1 triage: read `AGENT_RUNTIME_BUILD_TODO.md`, report status, show next feature. NO building. |
| Manual | `/wakeup jarvis today work build-next` | L2 assisted: build 1 feature from `AGENT_RUNTIME_BUILD_TODO.md`, verify, update |
| Manual | `/wakeup jarvis today work build-5` | Build up to 5 features in sequence from `AGENT_RUNTIME_BUILD_TODO.md` |
| Manual | `/wakeup jarvis today work build-10` | Build up to 10 features in sequence from `AGENT_RUNTIME_BUILD_TODO.md` |

Loop does NOT auto-trigger on cron. Only runs on your command.

---

## EXECUTION (every trigger)

1. Read `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` — SOLE data source
2. Read safety constraints from `memory/loops/loop-constraints.md`
3. Execute phases:
   - Phase 1 (Triage): count done/remaining, report current phase + next unbuilt feature
   - Phase 2 (Plan): read the spec, plan build approach
   - Phase 3 (Build): implement with tests, edge cases, security
   - Phase 4 (Verify): run tests, check type errors, ensure checklist passes
   - Phase 5 (Update): mark `[x]` in `AGENT_RUNTIME_BUILD_TODO.md`, update progress counters
4. After each feature: append to `memory/loop-run-log.md`
5. 3-attempt cap: same feature fails 3x → STOP, escalate to Boss
6. P2/P3 files are NEVER accessed. Zero references.

---

## PHASE ROUTING

| Phase | Skills |
|---|---|
| Triage | Read `AGENT_RUNTIME_BUILD_TODO.md`, report next unbuilt feature |
| Plan | Read feature spec from TODO, design approach |
| Build | Implement with tests, edge cases, security hardening |
| Verify | `tsc --noEmit`, run test suite, verify checklist |
| Update | Mark `[x]`, update counters in `AGENT_RUNTIME_BUILD_TODO.md` |

---

## ACTIVE PROGRESS

**P0 — Agent Runtime + Intelligence (10/11 DONE):**
- [x] #1 AgentRuntime class
- [x] #2 Streaming AI Provider
- [x] #3 Tool Registry
- [x] #4 Tool-Use Protocol (ReAct)
- [x] #5 Tool Descriptor System
- [x] #6 Wire Up Existing Infrastructure
- [x] #7 Agent Configuration System
- [x] #8 Lifecycle Management
- [x] #9 Session Manager
- [x] #10 Agent Event Emitter
- [ ] **#11 Agent Queue System** ← NEXT

**P1-P5 + G/M/K/S:** Deferred until P0 is 100% complete.
