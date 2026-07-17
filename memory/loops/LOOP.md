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
| Current Phase | P4 — Advanced Features + RAG + Voice + GenUI (1/33 in progress) |
| Progress | **60/136 total** (P0: 11/11 ✅, P1: 19/22 ✅, P2: 20/21 ✅, P3: 9/9 ✅, P4: 1/33 ✅) |
| Next Item | P4 — Advanced Features + RAG + Voice + GenUI (#61-#93, 32 remaining) |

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

## 🔴 EXECUTION (every trigger) — 6-PHASE WORKFLOW IS MANDATORY

**RULE 11 (loop-constraints.md) applies.** All 6 phases MUST fire in order. No skipping. No merging. No reordering.

1. Read `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` — SOLE data source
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
8. **P2/P3 files are NEVER accessed.** Zero references.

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

## ACTIVE PROGRESS

**P0 — Agent Runtime + Intelligence ✅ 11/11 COMPLETE:**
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
- [x] #11 Agent Queue System

**P1-A: Multi-Agent Orchestration ✅ 3/3 COMPLETE:**
- [x] #12 Sequential Pipeline
- [x] #13 Manager-Worker
- [x] #14 Swarm (Mixture of Agents)

**P1-B: Subagent System ✅ 4/4 COMPLETE:**
- [x] #15 Subagent Spawning
- [x] #16 Subagent Depth Control
- [x] #17 Orphan Recovery
- [x] #18 Subagent Steering

**P1-C: Context Management ✅ 3/3 COMPLETE:**
- [x] #19 Context Assembly
- [x] #20 Context Maintenance
- [x] #21 Context Compression

**P1-D: Error Recovery ✅ 6/6 COMPLETE:**
- [x] #22 Unicode Error Recovery
- [x] #23 Auth/Key Expiry Recovery
- [x] #24 Bad JSON Recovery
- [x] #25 Network Timeout Recovery
- [x] #26 Provider Fallback Chain
- [x] #27 Self-Healing Tool Calls

**P1-E: Prompt & Context Utils ✅ 3/3 COMPLETE:**
- [x] #28 Agent Prompt Templates
- [x] #29 Conversation Search & Retrieval
- [x] #30 Context Window Budget Management

**P1+ (M8, K1, K2) — deferred to later pipeline**

**P2 — Security + Manifests + Routing + Akari DM ✅ 20/21 COMPLETE:**
- [x] #31-#50 all built with tests (see AGENT_RUNTIME_BUILD_TODO.md for detail)
