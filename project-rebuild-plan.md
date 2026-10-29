# 📄 If I Rebuild This Project From Scratch

> **Project:** AethOS — autonomous AI business operating system.
> **Basis:** All 1,338 files read — server (101 routes, 297 agent files), frontend (50+ components), docs, deploy, tests. This plan assumes you want the SAME product vision (38-agent AI operating system for a founder) but built right: smaller, honest, tested, finishable.
>
> **Core insight from the read:** The problem was never the tech stack. Bun/Hono/React/Zod are excellent choices. The problem was **scope explosion + duplication + stubs + uneven testing**. A rebuild should be a **scope rebuild first, code rebuild second**.

---

## 1. 🛠️ What stack to use (and why)

### Verdict: **Keep ~90% of the current stack.** Change almost nothing about languages/frameworks.

| Layer | Choice | Why | Change from today? |
|-------|--------|-----|-------------------|
| **Runtime** | **Bun** | Fast, built-in test runner (`bun:test`), TS-native, single binary deploys. Your 7,035 tests already run here. | ✅ Keep |
| **Backend framework** | **Hono** | Tiny, fast, edge-ready, first-class middleware model — perfect for the "fortress wraps everything" pattern. | ✅ Keep |
| **Validation** | **Zod v4** | Already used in ~23 route files; the rebuild makes it 100%. Schema = types = docs from one source. | ✅ Keep, enforce everywhere |
| **Language** | **TypeScript strict** | `strict: true`, no `any` in routes (found: heavy `any` in ObservabilityDashboard etc.). | ✅ Keep + tighten |
| **Storage (default)** | **JSON/JSONL file stores** via one hardened `BaseFileStore` | Data sovereignty IS the product: local files, zero-dep, trivial backups. The current atomic `.tmp`→rename+.bak design is good. | ✅ Keep, fix inconsistencies |
| **Storage (optional)** | **Postgres + Drizzle ORM** | For teams/multi-instance later. Already in package.json. Make it a real, tested second mode — not a half-wired dream. | ✅ Keep, finish it |
| **Frontend** | **React 19 + Vite + Tailwind** | Fast dev, huge talent pool, your design system ("Warm Glass Pro") works. | ✅ Keep |
| **Frontend routing** | **React Router (or TanStack Router)** | The #1 frontend gap: today zero URLs, view-switching in a 642-line App.tsx. | 🆕 **ADD** |
| **Server state** | **TanStack Query (React Query)** | Replaces 10s/30s ad-hoc polling everywhere with one cache, dedupe, stale-while-revalidate. | 🆕 **ADD** |
| **UI primitives** | **Keep `components/ui/` (Base UI + CVA)** | Button/card/sidebar primitives are solid. | ✅ Keep |
| **Component demo kit** | **Delete root `components/` template kit** | 23 files of another product's demo (fake user "Shaban Haider", fake CSAT charts). | 🗑️ **REMOVE** |
| **3D** | **Remove Three.js** | One decorative particle surface doesn't justify the bundle/GPU cost (and it has a hooks-rule risk). | 🗑️ **REMOVE** |
| **API tests** | **bun:test** | Already standard. Kill the 1 straggler vitest route test — one runner only. | ✅ Keep (normalize) |
| **E2E** | **Playwright** | Already a dependency for the browser agent — reuse for E2E journeys. | 🆕 **USE it for tests** |
| **Frontend tests** | **Vitest + React Testing Library** | Matches Vite ecosystem; currently ZERO frontend tests. | 🆕 **ADD** |
| **Observability** | **In-app OTel + structured logs (built-in)** | Your observability module is the best-tested part (27 test files). Full Prometheus/Grafana/Jaeger stack = optional profile only. | ✅ Keep (scope down) |
| **Deploy default** | **Docker Compose single container** | Target user is a founder on one machine. | ✅ Keep as default |
| **Deploy advanced** | **Keep Helm chart, freeze features** | Useful for one future enterprise customer; don't grow it now. | ⏸️ Freeze |
| **CI** | **GitHub Actions (bun lint → test → build)** | Exists; add coverage gates + `bun audit`. | ✅ Keep + harden |
| **AI providers** | **3–4 official (Anthropic, OpenAI, Google/DeepSeek, Ollama) + custom OpenAI-compatible escape hatch** | Adapter-free expansion via the custom provider feature you already built. | ✅ Keep, cut fake adapters |

### Deliberately NOT chosen (and why)
- **Next.js** — SSR adds complexity for an authenticated local dashboard; Vite SPA is simpler and already works.
- **Python/FastAPI** — a rewrite tax with no language-shaped blocker found in 1,338 files (see not-needed #21).
- **Microservices / service mesh** — modular monolith with clear module boundaries is correct at this scale (not-needed #11).
- **Redis/NATS event bus** — single-process event bus with DLQ is enough until multi-instance is a proven need.
- **Prisma** — Drizzle already present, lighter, TS-first. One ORM, not two.

---

## 2. 💾 What to KEEP from the old project

These are genuine assets — port them nearly verbatim:

### Tier 1 — Port as-is (battle-tested)
1. **`server/lib/` kernel**: `BaseFileStore` (atomic writes, .bak recovery, mutex), `BaseRouter.createHandler`, `ApiError` — the shared plumbing works. Fix the one bug (`log()` always-`logger.error`).
2. **Fortress middleware pattern** (rate limit, IP allowlist, HMAC signing, 404-hiding) — but fix the default-open trap (see mistakes).
3. **Keystore** AES-256-GCM implementation + `setup.mjs` integration.
4. **Kill-switch system** (auto-triggers, cascade rules, audit) — 24 test describes; best-designed safety module.
5. **Observability module** — logger, tracing, metrics, SSE log streams, alert rules; 27 test files. The quality benchmark.
6. **Prompt assembly system** — layered base/dept/safety/action composition, versioning, deploy/rollback. Fix: tokenizer consistency + safety-layer-included guarantee.
7. **Department instructions compiler** — 37 depts × 18 sections, XML compiler, deploy readiness. Fix: replace keyword test harness with real execution tests; fix `/undeplyed` typo.
8. **Policy engine + 60 seed policies** (after raising its thin test coverage).
9. **Agent runtime core** — the loop with iteration/error caps, steering (RUN/PAUSE/STOP), lifecycle state machine, queue priorities. Fix: native tool-use instead of regex parsing.
10. **Tool registry + descriptors** (risk levels, approval flags) — fix the execution-time re-check gap.
11. **Context management** — assembly/budget/compression layers (fix chars-vs-tokens mismatch).
12. **Error taxonomy** — provider-fallback, bad-json, timeout, auth recovery, self-heal-tools.
13. **Security stack pieces** — sandbox layers, SSRF allowlist, redaction patterns, hash-chained audit trail, RBAC permissions.
14. **3-tier memory** (working/episodic/semantic) + knowledge base design.
15. **Hallucination 10-component pipeline** design + seeds.
16. **Acquisition engine** (37 endpoints, strong tests) — the best-built growth module.
17. **Orchestrator DAG engine** — validate/topo-sort/checkpoint/DLQ/retry.
18. **Universal App Contract** + `/ingest` receiver (after hardening auth).
19. **MCP server/client + security blocklist.**
20. **Cost optimization layers** (budgets, router, caches) — the 94% savings story is real architecture.
21. **SaaS bridge adapters** (GitHub/Gmail/Slack) as connector templates.
22. **Resilience suite** (doctor/healer/predictor/chaos/autopsy/commander) — as-is, schedule the chaos drills.
23. **Trust L0–L5 + progressive autonomy thresholds.**
24. **Design system** `index.css` (Warm Glass Pro tokens) + `components/ui/` primitives + FounderDashboard registry/widget/error-boundary pattern (the most mature frontend slice).
25. **Typed API client** `src/api/client.ts` (namespaced, timeouts, error mapping).
26. **Seed data** — 38 agents, policies, SOPs, department blueprints (real content, hard to recreate).
27. **Deploy assets** — Dockerfile, compose, Helm chart, blue-green scripts, CI workflows.
28. **Installers** — `setup.mjs` (after fixing the `YOUR_ORG` placeholder URLs).
29. **Test patterns** — the temp-dir `setDataDirOverride` harness, no-key-leak security tests (exemplary), evolve.test edge-case style.
30. **Documentation that's TRUE**: `THE_BUSINESS_OS_BIBLE.md` structure, ADRs, testing blueprint — after reconciling numbers.

### Tier 2 — Keep the concept, rewrite the code
- Approvals (merge 3→1), messaging (merge 2→1), schedulers (merge 4→1), analytics (merge 3→1), events+contract (merge 2→1), trust dual (share scoring kernel).
- Frontend `App.tsx` — keep feature views, re-house under React Router + Query.

---

## 3. 🗑️ What to THROW AWAY completely

| Item | Why it goes |
|------|-------------|
| `components/` root template kit (23 files) | Another product's demo data; splits design effort; fake user identity. |
| `src/components/ModelEvaluation.tsx` | 100% fake ("No AI backend connected"), superseded by ModelLab. |
| `OrchestratorPage` demo-data fallback | Fake flows masquerading as real data — dishonest failure mode. |
| Three.js + `dotted-surface.tsx` | Decorative GPU cost; hooks-rule risk; `bg-pattern` covers it. |
| `server/fine-tune/` (6 endpoints) | Non-functional: no persistence, fake metrics, missing adapters. Delete until a real prompt-based need fails. |
| `nocobase-builder.ts` (40 endpoints, 0 tests) | A whole no-code platform inside your OS. Feature-flag off → delete. Need no-code? Connect real NocoBase via App Contract. |
| Mock framework adapters (Agno/CrewAI/AutoGen/LangChain) | `simulateWork()` fakes reporting `isAvailable: true` — dishonest. Remove until one real adapter is needed. |
| 3 stub RAG adapters (Cohere/LlamaIndex/LangChain) | Throw `NotImplementedError` stubs. |
| `approvals.ts` legacy 3-endpoint route | Folded into unified approval-system. |
| Duplicate: `multi-channel-gateway` OR `akari-dm` (keep 1) | 51 duplicate endpoints. |
| Duplicate: `psyche.ts` slim route (keep `psyche-engine`) | Superseded. |
| Duplicate: `analytics.ts` + `cost-analytics.ts` + `agent-analytics.ts` → 1 | Fold into observability queries. |
| Duplicate: `events.ts` DLQ vs `contract.ts` DLQ → 1 | One dead-letter shelf. |
| `schedules.ts` direct `writeFileSync` path | Dangerous full-replace + bypassed store layer. |
| `unit-economics` missing-API orphan | Wire it properly or cut it (storage root is also wrong). |
| `entity` of fabricated stats in `psyche/engine.ts` | Violates "never fabricate." |
| Keyword-only "AI" `generateTasks` + department keyword test harness | Rename honestly or make real. |
| Stale docs: `memory/loops/LOOP.md` conflicting counts, `about-project.md` stale numbers, placeholder `YOUR_ORG` installers, unfilled todo checkboxes | Reconcile to one truth or delete. |
| `express` dependency | Hono is the server; express is dead weight in package.json. |
| Mixed vitest route test (1 file) | Normalize to bun:test. |
| 30+ `prompts/store/backups/` timestamped junk files in git | Backup artifacts don't belong in the repo. |
| XOR `credential-manager` | Replace with keystore AES-GCM. |

**Rough cut:** ~1,338 files → target **~350–450 files** for the rebuild (code+tests+docs), roughly 1/3 the size.

---

## 4. 📦 The product scope for v1 (rebuild means cutting too)

Rebuild only makes sense against a **narrower v1** — the "Gmail-first MVP" your own `PYTHON_REBUILD_KEEP.md` gestures at, but inside the good TS stack:

**v1 = "The Founder's 5-Minute Cockpit"**
1. Auth (fortress, mandatory key) + keystore + settings
2. 5–8 agents (not 38): CEO, CFO, Support, Content, Research + heads
3. Unified approvals + kill-switch + policy (3 safety rails)
4. Agent runtime + tools + memory + knowledge
5. One integration path: Universal App Contract + 1–2 real connectors (Gmail + Slack)
6. Observability (logs, basic metrics, error store) + notifications digest
7. Cost budgets + provider router
8. FounderDashboard (real data only, no stubs)
9. Backup/restore + audit trail
10. SOP + tasks (honest, no fake AI)

**Deferred to v2+:** arena, evolution, nocobase, fine-tune, voice, influencer, acquisition channels, multi-tenant, marketplace, K8s, 38-agent org, psyche engine, growth/valuation, A/B lab, MCP ecosystem breadth.

*(If you disagree and want ALL systems: then don't rebuild — instead execute the "consolidate + finish" plan in project-not-needed.md on the existing repo. Rebuild without cutting scope just reproduces the same sprawl in new folders.)*

---

## 5. 🧱 Order to rebuild (step by step, nothing missing)

Each phase ends with **working, tested, demoable** software. No phase starts until the previous has CI green.

### Phase 0 — Decide & freeze (Day 1–2)
1. Lock v1 scope list above (write it down; resist additions).
2. Create the new repo (or clean branch): `aethos-v2`.
3. Set up: Bun, TS strict, ESLint/Prettier, `bun test`, GitHub Actions (lint→test→build), coverage report.
4. Write the **golden rules** in README: no stubs, no fabricated data, every route Zod-validated, every module tested, one scheduler/approval/analytics/event system — ever.

### Phase 1 — Kernel (Week 1)
5. Port `ApiError`, `BaseRouter` (createHandler, validateBody, safeInt, pagination), fix `log()` levels.
6. Port `BaseFileStore` + `FileLock` — fix the busy-spin + lock-steal bug (use proper async wait; no forced lock theft on timeout).
7. Unify storage root: one `getDataDir()` helper; ALL modules use it (kills the 3-convention drift).
8. Port `config.ts` + **mandatory** fortress middleware: refuse to boot without `FOUNDER_MASTER_KEY` (dev may auto-generate to `.env`, never run open).
9. Port keystore AES-256-GCM + unit tests (port `keystore.test.ts`, `config-security.test.ts`).
10. Port structured logger + error store (fingerprinting) + unhandled-rejection hook.
**Exit criteria:** server boots, rejects unauthenticated calls, stores data atomically, CI green.

### Phase 2 — Contract & API discipline (Week 2)
11. Define the route standard: Hono + Zod schema per endpoint + createHandler (100% — no raw handlers).
12. Build ONE `systemRouter` base: `/health /stats /config GET+PUT /seed /reset /export /import` — kills 40-file boilerplate duplication.
13. Unified error shape `{error, code, statusCode}` everywhere; contract test asserts it.
14. Import-body guards: size caps + Zod on every `/import` (fixes the 61-unguarded-JSON and bulk-import DoS classes).
15. Pagination standard (`paginationParams`) on all list endpoints.
**Exit criteria:** a sample CRUD system passes contract tests; malformed JSON → 400 everywhere.

### Phase 3 — Safety triangle (Week 3) — build BEFORE any agent autonomy
16. Merge approvals → one engine: classifier, queue, approve/reject/undo, audit; port seeds (`appr-seed-001/002`).
17. Port kill-switch fully (auto-triggers, cascades, audit) + founder-only gating tests.
18. Port policy engine + 60 seeds + raise test coverage (it was 1,235 lines / thin tests).
19. Port governance matrix + budgets — fix the day-rollover (re-read budgets daily) and audit keep-oldest bug (keep NEWEST).
20. Port shields — fix fail-open default (fail closed; require explicit authority).
21. Port hash-chained audit trail; add "daily head hash" publisher.
**Exit criteria:** red-team test: without key → 404; kill works; policy blocks seed violations; audit verifies.

### Phase 4 — Agent runtime (Weeks 4–5)
22. Port agent config schema + store (Zod, path-traversal-safe IDs, ShieldEngine on writes).
23. Port runtime loop — **replace regex tool-call parsing with native provider tool-use** + keep bad-json retry.
24. Port tool registry + descriptors; **enforce descriptor/sandbox check at execution time** (fixes protocol gap).
25. Port context management — ONE tokenizer everywhere (fix chars-vs-tokens; pick `len/4` or a real tokenizer, document it).
26. Port error taxonomy (fallback/timeouts/auth/bad-json/self-heal) + provider router with 3–4 official providers + custom provider support.
27. Port cost layer: budgets, response cache, model routing, circuit breaker + no-key-leak tests (port them).
28. Seed **5–8 agents** (tier rules: orchestrator/head/worker) + personalities.
29. Port trust L0–L5 + progressive autonomy + accountability (fix the no-op event subscriber).
30. Port memory (3-tier) + knowledge base with citations.
**Exit criteria:** one agent completes a multi-step task with a tool requiring approval; budget enforcement fires; failover drill passes.

### Phase 5 — Events, scheduling, workflows (Week 6)
31. ONE event bus: pub/sub + single DLQ + replay + schema registry (fold contract-bus events through it).
32. Universal App Contract + `/ingest` — **mounted WITH auth**: signature verification mandatory + integration tests (the current out-of-band mount was a found risk).
33. ONE scheduler: cron + event + manual triggers, missed-run catch-up, atomic store writes (never raw writeFileSync).
34. Port orchestrator DAG engine (checkpoint/DLQ/retry) + YAML import/export.
35. Port SOP engine — implement REAL disk check; port tasks engine — real AI generate or honest rename; real timeline or cut it.
**Exit criteria:** end-to-end: external app posts event → triggers scheduled workflow → agent runs → approval → audit; kill mid-run → checkpoint resume works.

### Phase 6 — Integrations (Week 7)
36. Port comms-hub — **add webhook signature verification, HTML sanitization (DOMPurify), real SMTP adapter or remove SMTP option, Gmail token refresh.**
37. Port SaaS bridge pattern with 2 real connectors (Gmail + Slack) + OAuth or env keys + rate budgets.
38. Port MCP server/client + blocklist + per-agent permissions + audit.
39. Cut: framework adapters, browser agent (v2 — Playwright dep stays for E2E only in v1).
**Exit criteria:** real email in → triage → draft → approve → send, verified with a real mailbox.

### Phase 7 — Frontend rebuild (Weeks 8–9)
40. Scaffold Vite + React + Tailwind + design tokens (port `index.css` verbatim).
41. **React Router** with URL-synced views + `React.lazy` route splitting.
42. **TanStack Query** for all server state; delete ad-hoc polling hooks; single polling config.
43. Port `api/client.ts` (typed per router schema — ideally generated from Zod).
44. Rebuild shell: Header, Sidebar, ErrorBoundary, DemoModeBanner (honest demo mode).
45. FounderDashboard: port registry + WidgetErrorBoundary + 18 widgets — **only widgets with real APIs**; delete/replace stubs (no $0 placeholders, no demo fallbacks).
46. Pages: Approvals (unified), Kill Switches, Agents/OrgChart, Observability, Settings (split the 1000-line monster into tabs from day one), Cost/Budgets, Knowledge, Memory, Tasks, SOPs.
47. Notification bell + digest feed + deep links to approvals.
48. Design-system audit: no raw hex, no emoji icons (Lucide only), dark mode, a11y focus states.
49. Mobile-responsive pass (PWA manifest optional).
**Exit criteria:** the 5-minute founder drill passes on real data; deep links work; Lighthouse sane.

### Phase 8 — Test & harden (Week 10)
50. Frontend Vitest+RTL: client, useDashboard, error boundaries, approval flows, kill actions.
51. Playwright E2E: login→dashboard→approve→audit; approval-required tool flow; malformed-JSON matrix; backup/restore roundtrip.
52. Auth matrix test: every dangerous endpoint × (no key, wrong key, right key).
53. Load test: 100 concurrent runs; budget enforcement holds; no OOM.
54. Chaos drills: provider kill → failover; disk-full → .bak recovery; restart mid-workflow → resume.
55. Security pass: `bun audit`, XSS corpus on comms HTML, injection corpus on QA, path-traversal fuzz on all `:name` params, verify `/ingest` signature enforcement.
56. Notification pipeline: critical/high/normal routing + dedupe + quiet hours (founder-absence) + test-alert button.
57. Reconcile docs: ONE status source (STATE.md), delete contradictory counts, fix installer URLs, ADR for every major rebuild decision (ADR-002 gap gets written).

### Phase 9 — Migrate & launch (Week 11–12)
58. Data migration script: old `~/.business-os/` JSON → new schemas (with dry-run mode + backup-before-migrate).
59. Port seed data (agents, policies, SOPs, department handbooks — the content assets).
60. Docker: single-container image with bundled static frontend; compose file with volumes for `~/.business-os`.
61. Helm chart: copy but freeze scope; smoke-test `deploy-smoke-test.sh`.
62. Soft launch: 3–5 real users / one real connected app (the original docs' own advice: "connect one real app, demo it").
63. SLOs live: latency, error rate, DLQ depth, approval wait time, daily spend; synthetic canary every 15 min.
64. Post-launch: only then queue v2 list (browser agent, 38-agent org, arena, acquisition…).

---

## 6. 💣 Biggest mistakes to avoid in the rebuild

1. **Rebuilding scope, not code.** The #1 mistake would be recreating all 156 systems in new folders. Cut to v1 FIRST (scope section above). The old repo's sprawl was a scope failure wearing a code costume.
2. **Repeating the stub sin.** No endpoint ships without its real implementation. No `simulateWork`, no line-splitter named "AI," no hardcoded "10,000 people." If it can't be real yet, it doesn't exist yet. (This single discipline prevents most of the 65+ bugs found.)
3. **Shipping auth that can be off.** Never again: "no-op when key unset." Boot fails without a key. Dev auto-generates one. `/ingest`-style endpoints get signature checks + tests. `VITE_FOUNDER_KEY`-in-browser pattern is banned — use httpOnly session cookies for the UI.
4. **Building agents before safety rails.** Phase 3 (approvals/kill/policy/governance) before Phase 4 (runtime). The old project had 136/136 runtime items and Phase 5 security at 0/6 — inverted priority.
5. **Two of everything.** The old repo's chronic disease: 3 approvals, 2 messaging, 4 schedulers, 2 event buses, 3 analytics. Enforce a **"one system" registry**: before creating a module, search existing. CI lint can even check directory-name collisions against a deny list.
6. **Skipping frontend tests "until later."** Later never comes. RTL tests for client + critical flows land in Phase 8 at the latest; new components require a test in review.
7. **Letting docs drift from code.** Every count/claim in docs links to a test or gets deleted. One STATE.md. (Old repo: 40 vs 45 vs 53 vs 154 systems claimed simultaneously — worthless as truth.)
8. **Optimizing deploy breadth over deploy correctness.** Compose path must work perfectly before touching Helm/K8s. (Old repo: 70 deploy files, broken `YOUR_ORG` installer placeholder — spectacle over substance.)
9. **Regex-level integrations.** Regex tool-call parsing, regex injection detection, raw `c.req.json()` ×61 — these are the brittle edges that fail in production. Native APIs, structured validation, Zod everywhere.
10. **In-memory critical state.** Fine-tune jobs, sandbox budgets, governance day-counters lived in module-level variables that reset on restart. Rule: if it matters after a reboot, it's in the store — tested by a restart test.
11. **Ignoring the systemic logger bug class.** `log()` always-error existed in ~9 modules because it was copy-pasted. Shared kernel code gets fixed ONCE, with a test that asserts level routing.
12. **Letting the frontend import server internals.** Components import types straight from `server/**` (policy, sop, tasks…) — rebuild with a shared `packages/contracts` (Zod schemas → types for both sides) so FE/BE can evolve independently.
13. **Adding marketplace/multitenancy/chat-bubbles mid-build.** Every item in project-not-needed.md gets a "no" during rebuild, in writing, so future-you can't rationalize it back in.
14. **Rewriting what's already good.** The instinct to "cleanly rewrite" the keystore/kill-switch/observability wastes weeks porting proven code. Copy, fix known bugs, test — don't re-architect working assets.
15. **No exit criteria per phase.** Vague phases = 34%-forever (the old project's actual trajectory). Every phase above ends with a demoable checkpoint; if it doesn't pass, next phase doesn't start.

---

## 7. ⏱️ How long it realistically takes

**Assumptions:** 1 senior builder (you + AI copilot), working focused; AI accelerates porting/tests significantly; "realistically" includes the hard parts (migrations, hardening) not just happy paths.

| Phase | Scope | Calendar time |
|-------|-------|--------------|
| 0 — Decide & freeze | Scope lock, CI | 2 days |
| 1 — Kernel (store, auth, keystore, logs) | ~15 ported modules | 1 week |
| 2 — API discipline + contract tests | Standards + base router | 1 week |
| 3 — Safety triangle (approvals/kill/policy/gov/audit) | 5 merged systems | 1–1.5 weeks |
| 4 — Agent runtime + memory + cost | The big one | 2 weeks |
| 5 — Events + contract + scheduler + workflows | 4 merged systems | 1 week |
| 6 — Integrations (comms, 2 connectors, MCP) | 3 systems | 1 week |
| 7 — Frontend rebuild (router, query, 10–12 pages) | Biggest UI chunk | 2 weeks |
| 8 — Test & harden (E2E, chaos, security pass) | Paying old debt | 1–1.5 weeks |
| 9 — Migrate, docs, soft launch | 3–5 real users | 1 week |
| **TOTAL** | | **~11–13 weeks (≈3 months)** |

### Confidence & variance
- **P50 ≈ 3 months** with the scope above and AI-assisted porting.
- **P90 ≈ 4–5 months** — realistic if: migrations are gnarly, you expand scope mid-build (the old project's #1 pattern — budget +2 weeks per relapse), or real-user feedback demands the connectors be deeper (OAuth flows add days each).
- **Fast path ≈ 6–7 weeks** possible ONLY by trimming further: drop MCP + knowledge + memory to stubs-with-real-interfaces (⚠️ ironic — that recreates stubs; better to cut the features), ship 5 agents, 6 pages.
- **What's easy (days each):** porting stores, seeds, design tokens, Docker, most Zod schemas, docs reconciliation.
- **What's hard (the real schedule risk):** auth done truly right (session model for UI), FE/BE contract package, data migration from old formats, E2E stability, comms security (signatures/sanitization), and **scope discipline** — the human part, not the code part.

### The honest comparison
| Path | Time to "honest v1 with real user" | Risk |
|------|-----------------------------------|------|
| **Rebuild per this plan** | ~3 months | Medium — clean base, known design, migration work |
| **Consolidate existing repo instead** (merge duplicates, fix 10 critical bugs, delete stubs, add router+tests in place) | ~1.5–2 months to same destination | Lower migration risk; higher drag from legacy sprawl |
| **Status quo (keep adding systems)** | Never — 34% → 40% → …, stubs compound | Highest — this is how 1,338 files with 18% route coverage happened |

**My recommendation, Boss:** If you love a clean slate psychologically → take the rebuild **with locked scope**. If you want users sooner → do the **consolidate path** using the same phase ordering (kernel → safety → runtime → integrations → frontend → tests) against the current repo. Either way, the list in this document — keep/throw/order/mistakes — is the map. The stack stays. The scope shrinks. The honesty goes up. That's the rebuild.

---

*Read: 1,338/1,338 files. Written for Boss by JARVIS.*
