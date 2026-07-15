# loop-budget.md — Token Budget & Run Limits

## Per-Session Budget

| Resource | Limit | Warning At | Stop At |
|---|---|---|---|
| Features built | 10 per session | 8 | 10 |
| Retries per feature | 3 attempts | 2 | 3 |
| Token budget | 5,000,000 tokens | 4,000,000 (80%) | 5,000,000 |
| Time (estimated) | 30 min | 25 min | 30 min |

## Per-Phase Token Estimates

| Phase | Est. Tokens | Notes |
|---|---|---|
| Phase 1: Triage | ~2,000 | Fast — read TODO, count, report |
| Phase 2: Plan | ~15,000 | /explain generation + spec |
| Phase 3: Build | 200,000 - 500,000 | Full implementation + all tests |
| Phase 4: Verify | ~30,000 | Run tests, run skills, check diff |
| Phase 5: Update | ~5,000 | Write 4-5 files |
| **Per feature** | **~252,000 - 552,000** | |
| **Per session (10 features)** | **~2,500,000 - 5,500,000** | |

## Budget Rules

1. If >80% token budget consumed mid-session -> pause ALL builds, switch to report-only mode
2. If 5M budget reached -> STOP immediately, save state, report to Boss
3. After each feature, subtract actual tokens from remaining budget
4. Token accounting self-calibrates after 5 features (actuals adjust estimates)

## Kill Conditions

| Condition | Action |
|---|---|
| Same feature failed 3x | Escalate to Boss. Do NOT retry. |
| Token budget >80% | Pause all builds. Report-only. |
| `memory/loops/STOP` exists | Abort before next phase. |
| Boss says "stop" | Kill switch. No questions. |
| Production incident | Pause immediately. |
| Breaking schema migration | Wait until migration verified. |
