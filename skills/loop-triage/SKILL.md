# Loop Triage Skill — Daily Status Check

## Purpose
Run a daily triage on MISSING_FEATURES_TODO.md and BUILD_STATUS.md to report what's ready, blocked, or in progress. Report only — never auto-fix.

## When Boss Says
- "Run daily triage"
- "What's the status?"
- "Jarvis, what should we build next?"

## Procedure

### Step 1 — Read State
Read these files in order:
1. `memory/MISSING_FEATURES_TODO.md` — full build plan, 145 systems
2. `.opencode/BUILD_STATUS.md` — what's complete, current phase
3. `.opencode/SESSION_CONTEXT.md` — what happened last session
4. `memory/loop-run-log.md` — recent history

### Step 2 — Analyze
Classify every pending system into:

| Status | Meaning | Example |
|--------|---------|---------|
| 🔵 **Ready** | All prerequisites done, no blockers, can build now | System #18 after #17 shipped |
| 🟡 **Blocked** | Needs a previous system or dependency first | System #21 needs #20 |
| 🟢 **Shipped** | Already built, mark complete | System #17 ✅ |
| ⚪ **Parked** | Not in current phase, skip | Phase 5+ systems |

### Step 3 — Report
Print a concise report:

```
📋 DAILY TRIAGE — 2026-07-08
─────────────────────────────
🔵 Ready to build: #18 Model Eval Lab
🟡 Blocked: #19 (needs #18), #20 (needs #19)
🟢 Shipped this week: #17 Model Routing
⚪ Parked: Systems #21-#131 (Phase 3+)

➡️ Suggested next: Build #18 — Model Evaluation Lab
```

### Step 4 — Append to memory/loop-run-log.md
Add one line at end of file:
```
| YYYY-MM-DD | 5m | daily-triage | N findings | 0 fixes | L1-report | ✅ |
```

### Step 5 — Update STATE (if exists)
Update STATE.md with latest findings.

## Safety Rules
- **NEVER** edit code. Report only.
- **NEVER** skip reading all state files.
- If no changes since last run, exit in <5 seconds.
- If build order is unclear, escalate to Boss.

## Example Output
```
📋 DAILY TRIAGE — 2026-07-08
─────────────────────────────
🔵 Ready: #18, #22
🟡 Blocked: #19 (needs #18)
🟢 Shipped: None
⚪ Parked: #23-#131

Tokens used: ~4k | Duration: 12s
```
