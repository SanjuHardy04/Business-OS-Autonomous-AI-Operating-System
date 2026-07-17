# Daily Workflow — What YOU Do vs What the LOOP Does

---

## YOUR DAY — 5 Minutes of Commands

```
TIME      YOU DO                                          LOOP DOES
───       ───────                                         ──────────

08:00     Wake up, coffee, open laptop                    — nothing yet —

08:02     Open terminal, type:                             Read STATE.md
         /wakeup jarvis today work                        Read AGENT_RUNTIME_BUILD_TODO.md
                                                           Count done/remaining
                                                           Report position

08:03     Sees output:                                     PHASE 1: TRIAGE
         ┌─────────────────────────────────────┐           ├─ using-agent-skills
         │ BUILD REPORT                         │           │  (.agents/skills/using-agent-skills)
         │                                      │           ├─ planning-and-task-breakdown
          │ Progress: 60/136 DONE                │           │  (.agents/skills/planning-and-task-breakdown)
         │ Next: #7 Agent Configuration System  │           └─ explain-system (built-in)
         │                                      │
         │ Build it? [Y/n]: _                   │
         └─────────────────────────────────────┘

08:03     Types: y                                       PHASE 2: EXPLAIN → PLAN
                                                           ├─ context-engineering
                                                           │  (.agents/skills/context-engineering)
                                                           ├─ spec-driven-development
                                                           │  (.agents/skills/spec-driven-development)
                                                           ├─ interview-me (if unclear)
                                                           │  (.agents/skills/interview-me)
                                                           └─ doubt-driven-development
                                                              (.agents/skills/doubt-driven-development)

08:04     Sees:                                          PHASE 3: BUILD
         ┌─────────────────────────────────────┐           ├─ test-driven-development
         │ Building #7 Agent Config...         │           │  (.agents/skills/test-driven-development)
         │                                     │           ├─ incremental-implementation
         │ Files:                              │           │  (.agents/skills/incremental-implementation)
         │  - agent-config.ts                  │           ├─ source-driven-development
         │  - agent-config.test.ts             │           │  (.agents/skills/source-driven-development)
         │  - types.ts                         │           ├─ code-simplification
         │  - schema.ts (Zod)                  │           │  (.agents/skills/code-simplification)
         │                                     │           └─ guard/careful (safety)
         │ Tests: 12/12 passing                │
         │ Edge cases: 8/8 covered             │
         └─────────────────────────────────────┘

08:06     Sees next:                                      PHASE 4: VERIFY
         ┌─────────────────────────────────────┐           ├─ code-review-and-quality
         │ #7 PASSED — ready                   │           │  (.agents/skills/code-review-and-quality)
         │                                     │           ├─ security-and-hardening
         │ Diff: +342 lines, -0 lines          │           │  (.agents/skills/security-and-hardening)
         │ No deletions detected.              │           ├─ debugging (if failed)
         │                                     │           │  (.agents/skills/debugging-and-error-recovery)
         │ Build next (#8)? [Y/n]: _           │           ├─ browser-testing (if UI)
         └─────────────────────────────────────┘           │  (.agents/skills/browser-testing-with-devtools)
                                                           └─ web-perf (if perf-critical)

08:06     Types: y                                       PHASE 5: UPDATE
                                                           ├─ documentation-and-adrs
                                                           │  (.agents/skills/documentation-and-adrs)
                                                           ├─ git-workflow-and-versioning
                                                           │  (.agents/skills/git-workflow-and-versioning)
                                                           └─ Manual: mark [x] in TODO,
                                                                  update BUILD_STATUS.md,
                                                                  append loop-run-log.md,
                                                                  append learnings.md
                                                           Repeats from PHASE 1...

         ┌─────────────────────────────────────┐
         │ Building #8 WebSocket Agent...      │
         └─────────────────────────────────────┘

08:10     Types: y again                                  Builds #9, #10...

08:18     Types: n                                        PHASE 6: REPEAT (stopping)
         "That's enough for today"                         ├─ context-engineering
                                                           │  (.agents/skills/context-engineering)
                                                           ├─ context-save (gstack built-in)
                                                           └─ ci-cd-and-automation (if needed)
                                                              (.agents/skills/ci-cd-and-automation)

                                                           Writes SESSION_CONTEXT.md
                                                           Appends loop-run-log.md:
                                                           | 2026-07-15 | 15min | build |
                                                           | 4 features | #7-#10 | L2 | OK |

08:18     Sees:                                           Done.
         ┌─────────────────────────────────────┐
         │ SESSION SUMMARY                     │
         │                                     │
         │ Built: #7, #8, #9, #10              │
         │ Tests: 48/48 passing (+12 new)      │
         │ Lines: +1,342, -0 deletions         │
         │ Tokens: 1.4M / 5M budget (28%)      │
         │                                     │
          │ Progress: 60/136 DONE               │
         │ Next tomorrow: #11 Agent            │
         │   Communication Protocol            │
         │                                     │
         │ See you tomorrow, Boss.             │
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
