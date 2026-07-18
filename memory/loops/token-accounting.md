# token-accounting.md — Actual Token Cost Tracking

> Self-calibrating budget. After 5 features, estimates adjust to match real averages.

---

## Feature Records

| # | Feature | Phase | Est Tokens | Actual Tokens | Delta | Date |
|---|---|---|---|---|---|---|
| — | (Loop infra) | Init | — | — | — | 2026-07-15 |
| M2 | RTK Token Compression | Build+Verify+Update | ~350k | ~180k (est) | -170k | 2026-07-18 |

---

## Running Averages

| Metric | Current Estimate | Actual Avg (last 5) | Adjustment |
|---|---|---|---|
| Per feature | ~350k | Not recorded | Pending calibration |
| Per session (10) | ~3.5M | Not recorded | Pending calibration |
| Triage | ~2k | Not recorded | Pending calibration |
| Plan | ~15k | Not recorded | Pending calibration |
| Build | ~350k | Not recorded | Pending calibration |
| Verify | ~30k | Not recorded | Pending calibration |
| Update | ~5k | Not recorded | Pending calibration |

> **Calibration status:** 60 features built under the loop, but actual token counts were never recorded (all "—"). Begin recording actuals starting from next build session (#61) so estimates self-calibrate after 5 features.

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
| M3 | Multi-Provider Fusion | ~75m est | 34 tests pass | engine ~446 LOC, route ~75 LOC | config-gated default OFF; no token cost unless enabled+providers set |
