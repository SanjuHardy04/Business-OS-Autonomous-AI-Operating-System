# #30 — Acquisition Readiness Package — Task List

| # | Task | File | Est. | Depends On | Done |
|---|------|------|------|------------|------|
| 1 | Types & Schemas | `types.ts` | S | — | ☐ |
| 2 | Section Collectors | `collectors.ts` | M | #1 | ☐ |
| 3 | Engine | `engine.ts` | M | #2 | ☐ |
| 4 | Routes | `routes.ts` | M | #3 | ☐ |
| 5 | Index + Wiring | `index.ts` + `server/index.ts` | S | #4 | ☐ |
| 6 | Tests (20+) | `engine.test.ts` | M | #1-4 | ☐ |
| | **Total** | **6 files** | **~1200 lines** | | |

**Verify after all tasks:** `bun test server/acquisition-readiness/engine.test.ts` — all pass, zero regressions.
