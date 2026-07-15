# token-accounting.md — Actual Token Cost Tracking

> Self-calibrating budget. After 5 features, estimates adjust to match real averages.

---

## Feature Records

| # | Feature | Phase | Est Tokens | Actual Tokens | Delta | Date |
|---|---|---|---|---|---|---|
| — | (Loop infra) | Init | — | — | — | 2026-07-15 |

---

## Running Averages

| Metric | Current Estimate | Actual Avg (last 5) | Adjustment |
|---|---|---|---|
| Per feature | ~350k | — | — |
| Per session (10) | ~3.5M | — | — |
| Triage | ~2k | — | — |
| Plan | ~15k | — | — |
| Build | ~350k | — | — |
| Verify | ~30k | — | — |
| Update | ~5k | — | — |

---

## Budget Health

| Budget | Status | Remaining |
|---|---|---|
| 5,000,000 per session | 🟢 Green | 5,000,000 (100%) |
| >80% warning | — | Not triggered |

---

## Calibration Rules

1. After each feature, record actual tokens per phase
2. After every 5 features, recalculate averages
3. Adjust future estimates to match real averages
4. If actuals exceed estimates by >20% for 3 consecutive features -> flag for review
