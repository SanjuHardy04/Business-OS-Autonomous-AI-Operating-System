# SESSION CONTEXT — Last Session State (UPDATED 2026-07-07 — System #16 Shipped)

> Updated at end of each session. Auto-loaded for continuity.

---

## SESSION 2: 2026-07-07 — System #16 Hallucination Prevention System (Built + Tested)

### What Happened

1. **System #16 fully built** — Hallucination Prevention System with all 10 components:
   - Intent Classification (7 types: factual, creative, code, analysis, support, strategy, unknown)
   - Risk Detection (4 levels: low/medium/high/critical, 10+ risk heuristics)
   - Claim Extraction (factual/opinion/external with multi-sentence parsing)
   - RAG Retrieval (Knowledge System integration with similarity scoring)
   - Multi-Model Verification (verifier chain with configurable models)
   - Evidence Verification (per-claim audit against sources)
   - Confidence Scoring (6 weighted metrics + intent risk, policy compliance)
   - Safety Validation (policy compliance check)
   - Citation Tracking (source attribution per supported claim)
   - Refusal Triggers (confidence < 0.50, policy violations, unknown intent)
   - Feedback Loop (founder overrides → auto-tune thresholds)

2. **Backend files created** (5 new files in `server/hallucination/`):
   - `types.ts` — 20+ Zod schemas, enums, config, colors, helpers
   - `store.ts` — JSONL event log (50K cap), config/feedback persistence, atomic writes, mutex
   - `engine.ts` — Full 10-component pipeline, auto-tune with FP/FN detection, fleet summary
   - `seeds.ts` — Default config, per-agent risk profiles (support 1.5x, legal 1.5x, eng 0.7x)
   - `routes/hallucination.ts` — 15 endpoints: health, list, summary, stats, config, check, agents, feedback, auto-tune, reset, labels

3. **AI router integration** (`server/ai/router.ts`): Every AI output passes through hallucination pipeline before delivery. Blocked outputs throw clear errors.

4. **Server registration** (`server/index.ts`): Routes mounted at `/api/hallucination`, auto-tune scheduler (daily), system initialized on startup.

5. **Dashboard widget** (`HallucinationWidget.tsx`): Confidence %, check/block/flags counts, block rate, health status, last check time.

6. **Full monitoring UI** (`HallucinationDashboard.tsx`): 3-tab interface (Overview, Config, Agents), stat cards, confidence gauge, risk breakdown, per-agent table with confidence bars, auto-tune button, enable/disable toggle.

7. **Sidebar** (`Sidebar.tsx`): "Hallucination Guard" added to INTELLIGENCE section.

8. **API client** (`api/client.ts`): Full hallucination API surface with 18 endpoint functions.

### Files Created/Changed
| File | Type | Lines |
|---|---|---|
| `server/hallucination/types.ts` | New | ~280 |
| `server/hallucination/store.ts` | New | ~280 |
| `server/hallucination/engine.ts` | New | ~380 |
| `server/hallucination/seeds.ts` | New | ~35 |
| `server/routes/hallucination.ts` | New | ~220 |
| `server/ai/router.ts` | Modified | +30 (2 hallucination checks) |
| `server/index.ts` | Modified | +10 (route + init + scheduler) |
| `src/api/client.ts` | Modified | +40 (API methods) |
| `src/components/Sidebar.tsx` | Modified | +1 (nav entry) |
| `src/components/HallucinationDashboard.tsx` | New | ~290 |
| `src/components/Dashboard/widgets/HallucinationWidget.tsx` | New | ~110 |
| `src/components/Dashboard/registry.ts` | Modified | +2 (import + widget) |
| `src/App.tsx` | Modified | +6 (view routing) |

### Test Results (All Passed)
| Scenario | Result |
|---|---|
| Support query (no KB) | Flagged for review (0.640) |
| Creative output | Pass with warning (0.710) |
| Legal output (no KB) | Flagged for review (0.630) |
| KB-supported output | Green passed (0.902) |
| Multi-model verified | Pass with warning (0.898) |
| Obvious hallucination | Blocked (0.484) |
| Disabled system | Pass-through (1.0) |
| Empty output | Flagged (0.630) |
| Opinion output | Flagged (0.665) — 1 opinion claim |
| External citation | Pass with warning (0.735) |
| Specific + KB | Green passed (0.904) |
| Mixed claims | Pass with warning (0.835) |
| Vague hedging | Flagged (0.630) — specificity 0.100 |
| Feedback recording | 18 entries stored |
| Auto-tune (10+ feedback) | Thresholds adjusted (loosened 0.20, tightened 0.11) |
| Health check | Returns full system status |
| Stats computation | Aggregates fleet-wide metrics |

### Current State
- **Phase 2: 8/10 complete** (#11-#17 shipped except #18 Model Eval Lab, #19 AI Memory, #20 Observability)
- **Total: 20/132 systems shipped (15.2%)**
- **Next systems:** #18 Model Evaluation Lab, #19 AI Memory & Context, #20 Observability

---

## SESSION: 2026-07-07 — Sandbox Polish + Fortress Fixes + HMR Live Log

### What Happened

1. **Fortress middleware fixed** — Returns proper HTTP status codes instead of blanket 404:
   - 401: Wrong or missing founder key (was 404 "Not found")
   - 403: IP not in allowlist (was 404 "Not found")
   - 429: Rate limit exceeded (was 404 "Not found")
   - Each response includes a descriptive hint about how to fix the issue

2. **Frontend client.ts updated** — `handleApiResponse` shows meaningful messages for 401/403/429 instead of generic "Server error"

3. **Sandbox route ordering fixed** — Static routes (`GET /summary`, `GET /config`, `GET /agents`, `GET /observations`) moved before parameterized `GET /:id`. Previously, `/:id` matched "summary", "config", etc., returning "Experiment not found".

4. **Sandbox demo mode seeding** — `orchestrator.ts`: `loadState()` calls `seedDemoData()` when experiments file is missing/empty and `isDemoMode()` returns true. Seeds 4 experiments (customer support auto-reply, SEO meta, hotfix pipeline, Instagram reel content) + 4 agent states with varied access levels.

5. **Sidebar active tab restyled (Option 4)** — Active tab: `-translate-y-px` lift, `border-b-2 border-emerald-400` bottom border, 4px green dot under icon, subtle shadow. Inactive: flat, no border, no lift.

6. **HMR Live Log box** — `scripts/dev-all.cjs` adds a bordered "📦 Code Live Log" box rendered in-place below the summary panel. Detects `[vite] (client) page reload/hot updated` lines, collects last 5 in rolling buffer, redraws box using ANSI cursor movement (`\x1b[A` up + `\x1b[J` clear-down). Non-TTY fallback prints normally.

7. **`prefixProcess` `'skip'` return support** — The `onLine` callback can now return `'skip'` to suppress default printing. HMR lines are captured by the callback and excluded from normal output. **Bug found and fixed**: The `onLine` callback was called twice per line (once at line 24, once at line 32). Removed the first redundant call.

8. **Empty box on startup** — `drawHmrBox()` called immediately after summary panel shows, displaying "(waiting for file changes...)" state.

9. **Vite ANSI code stripping** — Debug run revealed Vite outputs ANSI escape codes even when stdout is piped on Windows. The `➜  Local:` line has bold ANSI codes wrapped inside "Local" (`\x1b[1mLocal\x1b[0m:`), breaking `line.includes('Local:')` and the URL regex. Fixed: `clean = line.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')` before all matching.

10. **SOP engine `require()` crash** — `Auto-SOP "Schedule Social Media Post"` failed at `engine.ts:253` and `:325` with `ReferenceError: require is not defined` (ESM context). Fixed: added `getExecution` to the import line, removed both `require('./store')` calls. Verified: zero `require()` calls remaining in file.

### Files Changed This Session

| File | Changes |
|---|---|
| `server/middleware/fortress.ts` | Returns 401/403/429 with descriptive error messages |
| `src/api/client.ts` | Error handling for 401/403/429 |
| `server/routes/sandbox.ts` | Route ordering: static before `/:id` |
| `server/sandbox/orchestrator.ts` | `seedDemoData()` for demo mode |
| `src/components/Sidebar.tsx` | Active tab Option 4 styling |
| `scripts/dev-all.cjs` | HMR box, `'skip'` return, fixed double-callback, ANSI stripping for Windows |
| `server/sop/engine.ts` | Replaced `require('./store')` with ESM imports (fixes auto-SOP crash) |
| `.opencode/SESSION_CONTEXT.md` | This update |
| `.opencode/BUILD_STATUS.md` | No change needed (#15 already ✅) |
| `PROJECT_MEMORY.md` | Bug fixes table updated, current state updated, dev scripts note updated |
| `MISSING_FEATURES_TODO.md` | Already had #15 ✅, no change needed |

### Git State
- **Branch:** main
- **Committed:** Sandbox #15 + dev scripts committed in prior session
- **Uncommitted:** `package.json` (script changes), `MISSING_FEATURES_TODO.md` (ticked #15), `.opencode/*` (memory updates), `fortress.ts`, `client.ts`, `sandbox.ts`, `orchestrator.ts`, `Sidebar.tsx`, `dev-all.cjs`

### Key Decisions Made
- **Fortress obscure-404 → proper HTTP codes**: Better DX for debugging, no security regression (codes are standard)
- **Sandbox demo mode auto-seeds on first load**: Real data persists once experiments are created via API
- **Sidebar Option 4**: Subtle lift + dot is more refined than full pill or glow, matches "premium feel"
- **HMR box uses ANSI cursor movement**: Cleaner than clearing full screen; non-TTY fallback for CI/redirect
- **`onLine` callback fires once**: Previously fired twice (before and after noise filter) — consolidated to single call
- **ANSI stripping before matching**: Vite on Windows pipes ANSI codes; strip before checking `includes()` and regex
- **SOP `require()` → ESM import**: Two `require('./store')` calls in ESM file crash auto-SOP scheduler

### Remaining Work
- Need to test `npm run dev:all` to verify all fixes work together (demo data, sidebar, HMR box)
- 113 systems remain (next: #16 Hallucination Prevention, #64 MCP Server, #21 Kill Switch)
- `VITE_FOUNDER_KEY` must match `FOUNDER_MASTER_KEY` in `.env` for Fortress to allow API calls
- `DEMO_MODE=true` in `.env` enables sandbox demo data auto-seeding

### Notes
- Summary panel + HMR box now use ANSI-stripped lines — should appear correctly on next `dev:all` run
- SOP auto-scheduler no longer crashes — `require()` replaced with proper ESM imports
- All memory files updated to reflect 19/132 systems shipped (14.4%)
- No `npm install` was run during this session
- Boss approval was received before each change