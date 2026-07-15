# Daily Workflow — What YOU Do vs What the LOOP Does

---

## YOUR DAY — 5 Minutes of Commands

```
TIME      YOU DO                                          LOOP DOES
───       ───────                                         ──────────

08:00     Wake up, coffee, open laptop                    — nothing yet —

08:02     Open terminal, type:                             自动读取 STATE.md
         /wakeup jarvis today work                        读取 AGENT_RUNTIME_BUILD_TODO.md
                                                           计数完成/未完成
                                                           报告当前位置

08:03     Sees output:                                     PHASE 1 TRIAGE:
         ┌─────────────────────────────────────┐            ├─ using-agent-skills (meta-router)
         │ 📋 BUILD REPORT                      │            ├─ planning-and-task-breakdown
         │                                       │            └─ explain-system
         │ Progress: 7/136 DONE                  │
         │ Last built: #6 Basic Agent (passed)   │
         │                                       │
         │ Next: #7 Agent Configuration System   │
         │ Tasks: 3 sub-items identified         │
         │                                       │
         │ Build it? [Y/n]: _                     │
         └─────────────────────────────────────┘

08:03     Types: y                                       PHASE 2 EXPLAIN → PLAN:
                                                            ├─ context-engineering
                                                            ├─ spec-driven-development
                                                            ├─ interview-me (if unclear)
                                                            └─ doubt-driven-development

08:04     Sees:                                          PHASE 3 BUILD:
         ┌─────────────────────────────────────┐            ├─ test-driven-development
         │ 🔨 Building #7 Agent Config...      │            ├─ incremental-implementation
         │                                       │            ├─ source-driven-development
         │ Files:                                │            ├─ code-simplification
         │  ├─ agent-config.ts                  │            └─ guard/careful (safety)
         │  ├─ agent-config.test.ts             │
         │  ├─ types.ts                         │
         │  └─ schema.ts (Zod)                  │
         │                                       │
         │ Tests: 12/12 passing                  │
         │ Edge cases: 8/8 covered               │
         └─────────────────────────────────────┘

08:06     Sees next:                                      PHASE 4 VERIFY:
         ┌─────────────────────────────────────┐            ├─ code-review-and-quality
         │ ✅ #7 PASSED — ready                 │            ├─ security-and-hardening
         │                                       │            ├─ debugging (if failed)
         │ Diff: +342 lines, -0 lines            │            ├─ doubt-driven-development
         │ No deletions detected.                │            ├─ browser-testing (if UI)
         │                                       │            └─ web-perf (if perf-critical)
         │ Build next (#8)? [Y/n]: _             │
         └─────────────────────────────────────┘

08:06     Types: y                                       PHASE 5 UPDATE:
                                                            ├─ documentation-and-adrs
                                                            └─ git-workflow-and-versioning
                                                            Manual: mark [x] in TODO,
                                                                    update BUILD_STATUS.md,
                                                                    append loop-run-log.md,
                                                                    append learnings.md
                                                            Repeats from PHASE 1...

         ┌─────────────────────────────────────┐
         │ 🔨 Building #8 WebSocket Agent...   │
         └─────────────────────────────────────┘

08:10     Types: y again                                  Builds #9, #10...

08:18     Types: n                                        PHASE 6 REPEAT (stopping):
         "That's enough for today"                          ├─ context-engineering
                                                            ├─ context-save
                                                            └─ ci-cd-and-automation (if needed)

                                                            Writes SESSION_CONTEXT.md
                                                            Appends loop-run-log.md:
                                                            | 2026-07-15 | 15min | build  |
                                                            | 4 features | #7-#10 | L2     | ✅ |

08:18     Sees:                                           Done.
         ┌─────────────────────────────────────┐
         │ 📊 SESSION SUMMARY                   │
         │                                       │
         │ Built: #7, #8, #9, #10              │
         │ Tests: 48/48 passing (+12 new)       │
         │ Lines: +1,342, -0 deletions          │
         │ Tokens: 1.4M / 5M budget (28%)       │
         │                                       │
         │ Progress: 11/136 DONE                 │
         │ Next tomorrow: #11 Agent              │
         │   Communication Protocol              │
         │                                       │
         │ See you tomorrow, Boss.              │
         └─────────────────────────────────────┘

08:19     Close laptop. Go build your business.           — sleeping —
```

---

## WHAT THE LOOP DOES WHILE YOU'RE AWAY

```
TIME      LOOP BACKGROUND WORK (invisible to you)
───       ─────────────────────────────────────

08:30     — nothing, loop is idle —

12:00     — nothing, loop waits for /wakeup —

20:00     — nothing —

23:59     Automated: reads STATE.md
          Checks if STALE for >24h
          If stale: writes a "stale" note (no action)
          Checks STOP file (if present, stays killed)
```

The loop does NOTHING without you. No background processes, no cron jobs, no surprises. It only runs when you type `/wakeup jarvis today work`.

---

## YOUR TOTAL COMMITMENT PER DAY

| Action | Time |
|---|---|
| Type `/wakeup jarvis today work` | 3 seconds |
| Type `y` to build next feature | 1 second |
| Type `y` to build another | 1 second |
| Type `n` when done | 1 second |
| **Total** | **~6 seconds per day** |

The loop does everything else. You just approve or stop.

---

## WHAT YOU GET

| Metric | Per Session | Per Week (5 days) |
|---|---|---|
| Features built | 4-10 | 20-50 |
| Tests written | 12-30 new | 60-150 new |
| Lines of code | 1k-3k | 5k-15k |
| Your time spent | 6-15 seconds | 30-75 seconds |
| Regressions | 0 (guard checks) | 0 |
| Deletions without approval | 0 (blocked) | 0 |

---

## ONE-LINE SUMMARY

**You:** coffee + 6 seconds of typing. **Loop:** 10-15 minutes of building, testing, verifying, updating. **Result:** 4-10 features done per day, zero regressions, zero unapproved changes.
