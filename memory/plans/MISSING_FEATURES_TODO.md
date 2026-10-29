   # MISSING FEATURES — AethOS Build Order

> **🟢 ACTIVE BUILD — NOW BUILDING.**
> AGENT_RUNTIME_BUILD_TODO.md is **100% complete** (136/136 — all P0-P5 + G/M/K/S).
> This file is now the active build. Build one at a time, in order. No skipping.

> One at a time. No skipping. Each approved before next.

---

## PHASE 1 — FOUNDATION (Core Infrastructure)

- [ ] **#1 — DATA SOVEREIGNTY & SELF-SOVEREIGN AI ARCHITECTURE** ✅ Test Engine (18 tests, 1 bug)
  ALL business data (memory, context, knowledge, SOPs, customer data, company info, prompts, history) lives ONLY on local infrastructure. AI providers are stateless API endpoints — they receive queries and return responses, NEVER store or access business memory. Enables instant vendor switching without data loss. Provider API key = only thing shared. Switch Anthropic ↔ OpenAI ↔ Google ↔ Open-source with one config change. No training on your data. No vendor lock-in. Breach at provider = zero exposure of business intelligence.

- [ ] **#2 — UNIFIED SETTINGS HUB (Central Configuration)** ✅ Test Engine (23 tests, 0 bugs)
  Every API key, database key, model provider key, storage key, encryption key, and configuration setting lives in ONE place — the Settings page. One UI to add/remove/switch any key. Change Anthropic to OpenAI in 30 seconds. Swap database. Swap backup provider. No digging through code, no config files, no environment variables. All encrypted at rest. All validated. All hot-swappable without restart. This is the control center for the entire OS.

- [ ] **#3 — BACKUP & DISASTER RECOVERY** ✅ Test Engine (22 tests, 1 bug)
  Automated encrypted backups of ALL local data (`~/.business-os/` all subdirs). AES-256-GCM encrypted + gzip compressed `.bos-backup` format. Offsite backup to encrypted cloud storage (R2/B2) with PUT upload. One-click restore with pre-restore snapshot. Integrity verification (SHA-256 hash in header + AES-GCM auth tag). Auto-scheduler with configurable interval (hours). Retention policy auto-cleanup. Backup health monitoring dashboard. Ransomware protection via encryption + immutable offsite storage. Full Settings UI with backup list, verify, restore, upload, schedule config, offsite config. Implemented in 6 files: `server/backup.ts` (core engine), `server/routes/config.ts` (11 endpoints), `src/api/client.ts` (new methods), `src/components/Settings.tsx` (enhanced UI), `server/index.ts` (scheduler init).

- [ ] **#4 — SOP ENGINE** ✅ Test Engine (35 tests, 3 exports)
  Standard Operating Procedure system: CRUD, execution engine, seed SOPs for every department, trigger-based execution. *Phase 1: 18 seed SOPs across 5 existing departments. Remaining departments + full SOP catalog deferred.*

- [ ] **#5 — AI GOVERNANCE & PERMISSION SYSTEM** ✅ Test Engine (35 tests, 1 bug)
  Role hierarchy (founder, orchestrator, dept-head, worker, auditor, guest), permission matrix (26 actions × 6 roles, default-deny), spending limits (daily/per-action/monthly per agent with lock/unlock), action authority levels (L1-L6), append-only audit log (10K cap), human override (founder bypasses all), file-persisted with atomic writes.

- [ ] **#6 — DECISION PRIORITY SYSTEM** ✅ Test Engine (38 tests, 0 bugs)
  AI conflict resolution hierarchy: Security > Finance > Trust > Strategy > Growth. Priority scoring. Override rules. Production-hardened with mutex concurrency, corrupt file recovery, health endpoint, safe date parsing, structured logging, auto-expiry sweep, override undo window. Built: `server/priority/` (types, store, engine, override), `routes/priority.ts`, `PriorityDashboard.tsx` UI.

- [ ] **#7 — UNIVERSAL EVENT SYSTEM** ✅ Test Engine (25 tests, 1 export)
  Central event bus for system-to-system communication. Publish/subscribe with pattern matching (glob-style). Production-hardened: rate limiter (200/sec), depth guard (3 hops), idempotency dedup, 5s timeout, exponential backoff retry, Dead Letter Queue, write-ahead persistence, restart replay from cursor, per-file mutex, corrupt file recovery. Built: `server/events/` (types, store, bus), `routes/events.ts` (12 endpoints), `EventFeed.tsx` UI.

- [ ] **#8 — FOUNDER CONTROL DASHBOARD (Single Pane of Glass)** ✅ Test Engine (35 tests, 0 bugs)**
  Unified dashboard: Revenue, Costs, API spending, Model quality, Hallucination rate, Customer satisfaction, Security alerts, Marketing ROI, Ad spend, Conversions, Growth, Server health, Incidents, Agent performance. 14 widgets across 8.1 (backend aggregation engine), 8.2 (frontend UI), 8.3 (manual data + webhooks), 8.4 (connections hub hardened for production).

- [ ] **#9 — AI POLICY ENGINE** ✅ Test Engine (20 tests, 0 bugs)
  Global policy layer: 73 policies across 9 categories (Truth & Accuracy, Security & Privacy, Financial Safety, Customer Protection, Legal & Compliance, Quality Standards, Governance, Communication, Operational Safety). Evaluation engine with block/warn/log outcomes (48 block / 22 warn / 3 log). Severity distribution: 40 critical / 22 high / 11 medium / 0 low. Per-agent scope, severity grading, full violation audit trail (10K FIFO). Category checkers use regex-based pattern matching with extensible context flags (upgradable to LLM evaluation later).
  
  **Backend**: `server/policy/types.ts` (Zod schemas, 9 categories, enums), `store.ts` (FileStore with mutex, atomic writes, backup recovery, CRUD, violation audit), `engine.ts` (9 category checkers, 73 rule implementations, block/warn/pass), `seeds.ts` (73 seed policies), `routes/policy.ts` (12 endpoints).
  
  **Frontend**: `src/api/client.ts` (14 typed policy API methods), `src/components/PolicyEngine.tsx` (category browser, CRUD dialog, enable/disable toggle, violation log filterable by agent/policy/category/severity, test evaluator with live scenarios), `src/components/Sidebar.tsx` (Policy Engine entry with ScrollText icon in Operations).
  
  **Fixes applied**: Server crash fixed (Bun dev server port 3001 conflict — `BUN_PORT=9999`), stats endpoint fixed (added `policyCount`/`enabledCount` fields), ID remapping (60→73 shift, all IDs 1-73 sequential).
  
  **13 new policies added**: Hallucination pre-check (critical, block), prompt injection detection (critical, block), output sanitization (high, block), non-discrimination (high, block), third-party dependency vetting (high, block), copyright/IP protection (critical, block), comms consent (medium, warn), performance regression gate (high, block), deceptive behavior ban (critical, block), anti-speculation (high, warn), API rate limits (medium, warn), direct prod DB write ban (critical, block), canary deployment requirement (high, block).
  
  **Verification**: All 73 policies auto-seed and evaluate correctly. Direct DB write → blocked by pol-seed-072. Unknown output → blocked by pol-seed-054 (hallucination). Prompt injection → blocked by pol-seed-055. Stats return 73/73/0/9.

- [ ] **#10 — HUMAN APPROVAL WORKFLOW SYSTEM** ✅ Test Engine (24 tests, 1 fix)
  Decision classification (L1 auto / L2 approval required / L3 never auto). Approval request → Recommendation → Risk/Cost/Confidence → Founder decision → Logged. 8 new files: `server/approval/` (types, classifier, engine, store, seeds), `routes/approval-system.ts` (11 endpoints), `components/ApprovalSystem.tsx` (queue/history/stats/training views). All worst-case scenarios handled: L3 blocks $100K spend, rate limit 10/hr, 60s undo, auto-escalation every 2h, corrupt file recovery, mutex concurrency.

---

## PHASE 2 — INTELLIGENCE (Data & Learning)

- [ ] **#11 — AI TRUST GRADUATION SYSTEM** ✅ Test Engine (50 tests, 5 bugs)
  AI earns autonomy level by level through proven performance — never granted on day one. L1 Read Only → L2 Draft & Suggest → L3 Auto Low-Risk → L4 Auto Medium-Risk → L5 Full Autonomous. Each level has promotion criteria (e.g., 100 approved responses with ≥95% founder approval to graduate). Every action logged and scored. If accuracy drops below threshold, auto-demote. You sleep well because the AI has to EARN your trust, not assume it.

- [ ] **#12 — AI ACCOUNTABILITY SCORE** ✅ Test Engine (69 tests, 0 bugs)
  Every AI action gets scored like a credit score. Metrics: approval rate (how often you accept AI suggestions), correction rate (how often you edit before sending), escalation quality (right things escalated?), cost efficiency (cheapest adequate model used?), founder satisfaction (weekly rating 1-10), incident involvement (AI-caused incidents). Running 30-day average. Score < 7/10 → auto-reduce autonomy by 1 level. Score < 4/10 → full revert to read-only. You always know exactly how your AI is performing.

- [ ] **#13 — $1B VALUATION ENGINE (Growth Architect + Psyche Marketing + AI Influencer Creator)** ✅ Test Engine (35 tests, 0 bugs)**
  **Growth Architect**: Valuation engine tracking towards $1B. Configurable formula (ARR × multiple with growth/retention/margin adjustments). Milestone tracking (Seed → IPO). Hourly valuation snapshots. Auto-generated next actions.
  **Psyche Marketing Architect**: Neuroscience copywriting engine. 9 psychology frameworks (Cialdini, AIDA, PAS, BAB, FAB, Loss Aversion, NLP, 4Ps, Storytelling). Generates hooks + full content briefs per channel.
  **AI Influencer Creator**: 25 consistent AI avatars across diverse niches. Higgsfield.ai integration (Soul ID, Lipsync Studio). Video generation per influencer. Batch content creation pipeline.
  **Total**: 3 new agents → 38 total (35 existing + 3 new). Zero removed, zero changed. Only added.

- [ ] **#14 — KNOWLEDGE SYSTEM (Business Brain)** ✅ Test Engine (71 tests, 2 bugs)
  Vector DB. Central memory: SOPs, policies, customer knowledge, product knowledge, competitive knowledge, prompt library, incident history, lessons learned, AI evaluation history. Exportable.

- [ ] **#14.5 — 5-LAYER COST OPTIMIZATION SYSTEM** ✅ Test Engine (79 tests, 0 bugs)**
  Reduces AI API costs from $5,643/month to ~$340/month (94% savings). Covers #17 Model Routing + #24 Financial Safety. Five layers:
  - 🔹 **Layer 1 — Smart Max Tokens**: 6-tier budget table (micro 20 → complex 4096), keyword/intent classifier, auto-retry on truncation, circuit breaker (>50 req/min → 5 min block)
  - 🔹 **Layer 2 — Smart Model Router**: Per-task routing table (Anthropic + OpenAI, no Gemini). Micro/tiny → GPT-4o Mini ($0.60/M) or Haiku ($1.25/M). Complex → o3 ($40/M) or Opus ($75/M). Fallback chains per model. Simple override API: `POST /routes {"model":"haiku"}` auto-detects provider.
  - 🔹 **Layer 3 — Prompt Caching**: `cache_control: { type: "ephemeral" }` on all Anthropic system messages (90% read discount). OpenAI auto-cache parsed (50% discount).
  - 🔹 **Layer 4 — Response Cache**: 10K-entry LRU in-memory cache with per-task-type TTL (30s micro → 30min long, complex never cached). Concurrent request dedup. Time-sensitive prompt detection.
  - 🔹 **Layer 5 — Budget Enforcement**: Hard cap (95%), soft cap (80%), per-agent daily cap ($50), hourly throttle (optional), admin override.
  - **17 API endpoints** in `server/routes/ai-cost.ts`
  - **Files**: `server/ai/token-budgets.ts`, `model-router.ts`, `response-cache.ts`, `budget-enforcer.ts`, `cost-manager.ts`, `circuit-breaker.ts`, `router.ts`, `routes/ai-cost.ts`
  - **Server switched from tsx to Bun 1.3** — startup 45× faster (~2s vs ~90s)
  - **Chapter 11** in `docs/architecture/THE_BUSINESS_OS_BIBLE.md`

- [ ] **#15 — SELF-LEARNING SANDBOX** ✅ Test Engine (39 tests, 0 bugs)
  Safe experimentation pipeline: Observe → Analyze → Hypothesis → Sandbox Test → Safety Validation → Cost Validation → Founder Approval → Controlled Rollout. Reversible. Measurable.

- [ ] **#16 — HALLUCINATION PREVENTION SYSTEM (Trust Engine)** ✅ Test Engine (~62 tests, 0 bugs)
  Multi-layer reliability: Intent classification → Risk detection → RAG retrieval → Multi-model reasoning → Evidence verification → Confidence scoring → Safety validation → Final answer → Feedback. Citation system. Refusal triggers. `server/hallucination/` (5 files), Hono routes, AI router integration, dashboard widget, full monitoring UI.

- [ ] **#17 — MODEL ROUTING SYSTEM** *(covered by #14.5 Layer 2)*
  Smart router: Simple → cheap model. Medium → strong model. Complex → premium model. Escalation logic. Failover. Cost optimization. Quality tiers.

- [ ] **#18 — MODEL EVALUATION LAB** ✅
  Continuous testing: All models compared on accuracy, speed, cost, reliability, hallucination rate, reasoning quality. Auto-upgrade recommendations. Vendor lock-in prevention.

- [ ] **#19 — AI MEMORY & CONTEXT SYSTEM** ✅ Production — 72 tests across 3 suites, 0 bugs
  Three-tier memory architecture: Working (in-RAM LRU cache + atomic JSON persistence, 30min TTL, 50-turn cap, 1000-write/min circuit breaker), Episodic (append-only JSONL journal + in-memory index, per-agent 100 episode/hr rate limit, 100GB store cap, 90-day auto-archive to cold storage), Semantic (JSON fact store, overwrite+archive on supersede, contradiction detection with 0.2 confidence gap, resolution with winner/loser, TTL expiry pruning). Hybrid retrieval engine: BM25 keyword (×0.35) + entity match (×0.30) + exact field (×0.20) + recency decay (×0.15) scored in parallel. Permission isolation: working/episodic by agentId, semantic by department boundary + visibility flag (private/dept/global), crossDept reads require explicit flag + governance permission. Consolidation pipeline: archive stale working → extract facts from episodes → add to semantic → detect contradictions → prune expired. Auto-runs on startup + every 6h. 12 Hono API endpoints. 15 client API methods. 4-view MemorySystem frontend (Dashboard, Write, Episodes, Facts). Integrated: Sidebar nav, server init, route mount. Files: server/memory/ (7 files, ~1.5K LOC), server/routes/memory.ts, src/api/client.ts (memory namespace), src/components/MemorySystem.tsx. All 72 tests pass across 3 suites: engine (45), routes (18), benchmark (9). All edge cases covered.

- [ ] **#20 — OBSERVABILITY & LOGGING SYSTEM** ✅ Test Engine (75 tests, 0 bugs)
  Full observability stack: JSONL structured logging with rotation (daily files + gzip compression + retention), cost attribution per-model/per-agent, error classification (25+ patterns across 5 categories: system_error, model_error, hallucination, security_event, validation error), alerting (fire/dedup/ack/critical delivery via email+webhook), subsystem health checks (20 subsystems with configurable timeout), real-time metrics (p50/p95/p99 latency, request counts, error rates, Prometheus format), trace ID propagation through all requests, SSE log streaming endpoint for dashboards. All 75 tests pass. Production-hardened: nodemailer crash-safe (try/catch on dynamic import), no-OOM reads (10MB cap, 200K line limit), authentic gzip log compression, gracefule shutdown (interval cleanup on SIGTERM/SIGINT), false-positive resistant classifier (3-tier message length thresholds), bounded `getLogStats` (128KB head+tail scan). Auth-gated behind `founderOnly` middleware (all /api/observability/* routes).

- [ ] **#132 — AI MEMORY & CONTEXT SYSTEM (mem0 Architecture)** ✅ Production — hardened under #19
  All four mem0 memory types implemented (working, episodic, semantic) with agent-generated facts via consolidation extraction. ADD-only extraction from episodes. Hybrid retrieval: BM25 + entity match + exact field + decay scoring. Memory decay via TTL-based pruning (working) + date-based expiry (semantic). Multi-level scoping via agentId isolation + department filtering. 0 external dependencies — pure TypeScript implementation. Persistent to ~/.business-os/memory/. Production-hardened and fully tested under System #19 (72 tests, 3 suites).

- [ ] **#133 — OBSERVABILITY & LOGGING SYSTEM (OpenTelemetry)** ✅ SHIPPED (159 tests, 320 in observability suite)
  Enhances #20. Full production observability with OpenTelemetry tracing via OTLP HTTP export. Custom span bridge converts AethOS spans → OTel SpanData with traceparent propagation (`00-${traceId}-${spanId}-01`), attribute sanitization, deterministic sample rate (traceId hash). Hono auto-instrumentation middleware creates OTel spans per HTTP request (method, url, status_code, duration_ms). Config: `OTEL_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`, `OTEL_SAMPLE_RATE`. BatchSpanProcessor (maxQueueSize 2048, maxExportBatchSize 512, 5s delay, 30s timeout). Fire-and-forget — never blocks main thread. Source: agno (41K★). **Files**: `server/observability/otel.ts` (SDK singleton), `otel-bridge.ts` (span converter), `auto-instrumentation.ts` (Hono middleware). **Deps**: @opentelemetry/api@1.9.1, sdk-trace-base@2.9.0, exporter-trace-otlp-http@0.220.0, resources@2.9.0, semantic-conventions@1.42.0, prom-client@15.1.3.

  **v2 — 4 new subsystems built (2026-07-08):**

  **1. OpenInference-style AI instrumentation** (`server/observability/openinference.ts`):
  - `tracedLlmCall` wraps any AI provider call in OpenInference-compliant spans (`openinference.span.type: 'LLM'`, `llm.model`, `llm.provider`, `llm.agent_id`, `llm.task_type`, `llm.prompt`, `llm.system`, `llm.input_tokens`, `llm.output_tokens`, `llm.total_tokens`, `llm.latency_ms`, `llm.response.truncated`, `llm.cache_created_input`, `llm.cache_read_input`)
  - `tracedEmbedding` — OpenInference-style embedding spans (`openinference.span.type: 'embedding'`, `embedding.model`, `embedding.provider`, `embedding.dimensions`, `embedding.latency_ms`)
  - `wrapProviderWithOpenInference` — wraps any AIProvider with automatic tracing for all generate() calls
  - `recordSpanException` on LLM failures with latency attributes
  - All provider calls in `server/ai/router.ts` wrapped with `tracedLlmCall` (initial call + escalation retries in both model-mode and fallback-mode)

  **2. Structured log correlation** — `server/observability/log-correlation.ts`:
  - Thread-safe trace context manager (`setTraceContext`, `clearTraceContext`, `getTraceContext`)
  - `correlatedLogger` — drops in replacement for `logger` that auto-injects `traceId` into every log entry
  - Injected into `server/middleware/trace.ts` — `w3cTraceMiddleware` now calls `setTraceContext(spanId, traceId)` before request and `clearTraceContext(spanId)` after, so every log line during a request carries its trace_id
  - Config gated: `LOG_INJECT_TRACE_ID` (default: true)

  **3. Per-agent Prometheus metrics** — `server/observability/agent-metrics.ts`:
  - prom-client counters: `agent_runs_total` (by agent_id, agent_name, department), `agent_errors_total` (+error_type), `agent_token_usage_total` (+token_type: input/output), `agent_cost_total` (cents), `agent_tool_calls_total` (+tool_name), `agent_memory_operations_total` (+operation_type)
  - prom-client histograms: `agent_run_duration_ms` (buckets: 50ms-60s), `agent_llm_latency_ms` (buckets: 100ms-120s)
  - prom-client gauge: `agent_active_runs` (by agent_id, department — increments on run start, decrements on end)
  - All tracking functions: `trackAgentRun`, `trackAgentRunEnd`, `trackAgentError`, `trackTokenUsage`, `trackAgentCost`, `trackLlmLatency`, `trackToolCall`, `trackMemoryOp`
  - Dedicated `Registry` instance for agent metrics (isolated from subsystem metrics)
  - Injected into `server/ai/router.ts` — every LLM call tracks agent run count, token usage, and run end
  - Config gated: `METRICS_ENABLE_AGENT_METRICS` (default: true)

  **4. Prometheus /metrics endpoint with dual registries** — `server/routes/observability.ts`:
  - `GET /metrics` (Accept: text/plain or ?format=prometheus) — merges subsystem Prometheus format + agent metric registry into single output
  - `GET /metrics/agents` — dedicated agent metrics endpoint (prometheus format, correct content-type)
  - `POST /metrics/agents/reset` — resets all prom-client counters/gauges/histograms
  - Config gated via `METRICS_PROMETHEUS`, `METRICS_PROMETHEUS_PORT` (default: 9464)
  - **New config**: `METRICS_ENABLE_AGENT_METRICS`, `METRICS_ENABLE_OPENINFERENCE`, `LOG_INJECT_TRACE_ID` — all in `server/observability/config.ts`

  **Test results**: 159 tests pass, 0 fail, 0 TypeScript errors. All edge cases, worst-case, best-case scenarios covered.

- [ ] **#134 — DEPARTMENT AI INSTRUCTIONS (Production System Prompts)** ✅ (2026-07-13 — 43 tests)
  Enhances #44. Production-grade prompts using architecture from 130+ leaked prompts across 15 companies (system_prompts_leaks, 53K★). XML tag architecture for modular prompts. 3-layer safety (base → department → action). Deferred tool loading. Self-guarding prompts. Before/after examples embedded. Token budgets per section. Versioned prompts with migration path. Prompt testing harness. Source: system_prompts_leaks.

- [ ] **#146 — AGENTIC WORKFLOW ORCHESTRATOR (Kestra)** ✅ (2026-07-12 — 92 tests, 0 failures)
  Central pipeline DAG engine for multi-agent workflows. Declarative YAML flows chain agents with retries, timeouts, error handling, event triggers, backfill, and parallel execution. CFO AI's daily pipeline (pull Stripe at 6am → join HubSpot leads → compute CAC/LTV → push to Looker → Slack CEO) runs as one self-healing YAML flow. Without this: each agent fires independently — Stripe flakes, pipeline crashes silently, stale data reaches CEO. With this: pipeline retries, self-heals, real-time numbers. Replaces fragile spaghetti with deterministic orchestration. Different from #143 (Agent Fleet Orchestrator): #143 handles lifecycle (deploy/scale/heal agents), #146 handles pipeline DAGs (sequence/retry/parallel of agent *tasks*). Source: Kestra (27K★). Est. savings: $8,900/mo.
  
  **Build details**: 6 backend files (types, parser, engine, triggers, store, index), 1 route file (14 Hono endpoints), 2 frontend files (OrchestratorPage.tsx + Sidebar + App.tsx), 1 test file (92 tests). YAML-parsed DAG execution with topological sort (Kahn's algorithm), cycle detection, retry w/ exponential backoff, cascade failure, on_failed pause/skip/fail, AbortSignal timeout, checkpoint save/restore, queue depth tracking, event publishing. Trigger system: cron (setInterval), event (pattern match), flow_completion, manual. Stores: FlowFileStore (JSON per file + withFileLockSync), HistoryFileStore (JSONL append + retention), CheckpointStore (JSONL overwrite). All 92 tests pass across parser (11), DAG (10), validateFlow (5), Engine (18), FlowFileStore (6), HistoryFileStore (8), CheckpointStore (5), Triggers (8), Routes (18), Edge Cases (3). Fixed Hono route ordering bug (/health + /executions before /:id). Moved from Phase 2 (Addendum) into Phase 2 — shipped alongside System #19 et al.

---

## PHASE 3 — OPERATIONS (Execution & Control) — 12/12 ✅

- [ ] **#21 — KILL SWITCH SYSTEM**
  Instant stop: Marketing, Ad spending, Deployments, AI agents, Automations, APIs, Spending, Customer messaging. Emergency shutdown mode. Founder-only.

- [ ] **#21.1 — CRON SCHEDULER & JOB DEFINITIONS** ✅ (2026-07-25)
  Central cron engine: `schedules.json` definitions, `server/scheduler.ts` wiring, timezone-aware, per-job timeout/retry, observability (last run, next run, success/fail). Defines all recurring jobs: daily briefings, revenue sync, backups, health checks, SEO content, customer followups, anomaly scans.

- [ ] **#21.2 — AGENT LOOP WORKERS (Background Continuous Processes)** ✅ 18/18 tests pass
  Long-running background processes that run forever:
  - `monitoringLoop` — health checks, rate limits, disk, backup status, API provider health (every 30s)
  - `queueProcessor` — drains job queue continuously (blocking pop)
  - `anomalyDetector` — revenue/traffic/error/cost anomalies (every 60s)
  - `agentHeartbeat` — all agents report alive (every 10s)
  Auto-restart on crash, structured logging, health endpoint exposure.

- [ ] **#21.3 — 24/7 AUTOMATION INTEGRATION TESTS** ✅ SHIPPED (17 tests)
  End-to-end tests simulating 24h runtime: cron fires, events flow, loops process, anomalies detected, alerts fire, dashboard updates. Chaos testing: kill process mid-job, verify resume. Chaos: API provider down during cron job.

- [ ] **#21.4 — SCHEDULES.JSON (All Recurring Job Definitions)** ✅ SHIPPED (23 tests)
  Single source of truth for all cron jobs:
  - `morning-briefing` (6 AM daily)
  - `revenue-sync` (every 4 hours)
  - `backup` (every 15 min)
  - `health-check` (every 5 min)
  - `seo-content` (2 AM daily)
  - `customer-followup` (10 AM weekdays)
  - `anomaly-scan` (every minute)
  - `cost-scan` (every 5 min)
  - `cleanup-stale-sessions` (hourly)

- [ ] **#22 — COMMUNICATIONS HUB (AI Inbox)** ✅ (2026-07-25 — 15 tests)
  Unified AI-managed inbox across your product, customers, vendors, partners. AI reads all incoming communication, triages urgency, drafts replies, surfaces only what needs founder attention. One inbox to rule them all — not 5 scattered across products. Email, in-app messages, webhooks, contact form submissions. Triage categories: Critical (immediate), Important (today), Normal (this week), Low (batch). AI learns your voice over time.
  
  **Build details**: 6 files — `server/communications-hub/types.ts` (Zod schemas), `engine.ts` (HubEngine with JSONL persistence, inbox/history stores, triage/draft/read/stats), `email-adapter.ts` (Gmail API + SMTP), `routes.ts` (10 Hono endpoints at `/api/communications-hub`), `index.ts` (init + shutdown), `__tests__/engine.test.ts` (15 tests). Wired into `server/index.ts` (import, init after commServices, route mount, shutdown hook). All 15/15 tests pass, 0 TS errors, zero regressions across full suite (7138 pass / 8 pre-existing fail / 1 pre-existing error).

- [ ] **#23 — TASK & PROJECT MANAGEMENT**
  AI-managed task engine for your ONE active product. AI generates tasks from incidents, customer feedback, roadmap items, SOP triggers. Tracks what's in progress, blocked, next, done. Deadline management. Priority scoring. Surfaces only what needs founder decision. Simple kanban. AI assigns tasks to itself, you handle approvals.

- [ ] **#24 — FINANCIAL SAFETY (FinOps Controls)** *(covered by #14.5 Layer 5)*
  Hard API spending caps. Daily/weekly/monthly budgets. Circuit breakers. Auto shutdown. Budget forecasting. Usage simulation. Cost anomaly detection. Sandbox testing. Billing alerts.

- [ ] **#25 — UNIT ECONOMICS ENGINE**
  Track: Revenue per user, Gross margin, CAC, LTV, Retention, Churn, AI cost per customer, Cost per inference, Support cost, Ad ROI, Cash flow. Profitability optimization. **29 tests, JSONL persistence, rule-based optimizer, 8 Hono endpoints.**

- [ ] **#26 — DEVIL'S ADVOCATE SYSTEM (Co-founder Replacement)**
  Before every significant decision, the AI must argue AGAINST its own recommendation. Present Option A (recommended) + Option B (alternative) + three strongest counter-arguments against its own recommendation. This replaces the missing co-founder who challenges your ideas, prevents groupthink with yourself, and ensures you see the full picture before deciding. Especially critical for pricing, marketing spend, product direction, and partnership decisions. **20 tests, 6 files, DI-based mockable engine, JSONL persistence, 4 Hono endpoints.**

- [ ] **#27 — IRREVERSIBLE ACTION GUARD** ✅ (37 tests, 2026-07-25)
  Some actions can't be undone. This system adds extra protection layers based on risk: mass email to 10K+ customers (type confirmation required), deploy to production (mobile approve + desktop confirm), spend > $1K (cooling period), sign legal agreement (AI flags for human lawyer review), delete customer data (three confirmations + backup verification), fire/suspend AI agent (second verification cycle). One mistake at scale can kill a one-man business in hours.

- [ ] **#28 — FOUNDER INSURANCE (Business Continuity)** ✅ (24 tests, 2026-07-25)
  What happens when you're unavailable? Sleeping/weekend (8-48h): normal auto-mode with emergency-only interruptions. Sick (3-14 days): conservative mode, no new initiatives, weekly digest saved for review. Hospitalized (14-90 days): survival mode, freeze all spending, auto-respond "temporarily unavailable," no new commitments. Permanent incapacity (90+ days): trigger handover sequence, notify emergency contact, prepare full data export. Documented trigger conditions, no ambiguity, no chaos.

- [ ] **#29 — FOUNDER ABSENCE MODE** ✅ (26 tests, 2026-07-25)
  30-90 day safe mode: Conservative spending, no risky decisions, maintain customers, pause scaling, weekly reports saved. No chaos.

- [ ] **#30 — ACQUISITION READINESS PACKAGE** ✅ (23 tests, 0 bugs, 2026-07-29)
  Documentation, SOPs, clean financials, dependency mapping, security reports, audit logs, vendor contracts, infrastructure map. Transferable in weeks. 8 parallel collectors with graceful degradation, markdown export, Hono routes at `/api/acquisition-readiness`.

- [ ] **#31 — DATA PORTABILITY & EXPORT**
  Export: Customer data, prompts, workflows, AI config, analytics, knowledge. No vendor lock-in. Easy migration.

- [ ] **#135 — MULTI-CHANNEL MESSAGING GATEWAY**
  Unified messaging across 12+ channels (Telegram, WhatsApp, Slack, Discord, WeChat, Signal, SMS, Email, Instagram DM, Twitter/X DM, Messenger, Line). Single API for all. Per-channel identity, message threading, attachment handling, rate limiting. Hot-reload new channels at runtime. Founder responds from any channel, all sync to same thread. Source: CowAgent (45K★).

---

## PHASE 4 — GROWTH (Marketing & Customers) — 3/6 ✅

- [ ] **#32 — CUSTOMER PSYCHOLOGY ENGINE** ✅ (70 tests)
  Behavioral science triggers for acquisition, conversion, retention, referrals. Trust psychology. Social proof. Authority signals. NO dark patterns.

- [ ] **#33 — CUSTOMER ACQUISITION ENGINE** ✅ (56 tests)
  Organic: Instagram, Reels, UGC, AI influencers, SEO, community, referrals, short-form video. Paid: Meta ads, Google ads, TikTok, retargeting, creative testing. Full funnel.

- [ ] **#34 — AUTONOMOUS MARKETING ENGINE**
  AI UGC influencers, video generation pipeline, reel generation, hook testing, ad creatives, Meta ads, retargeting, viral content engine, content personalization, landing page testing. Budget-safe.

- [ ] **#35 — RETENTION & STICKINESS SYSTEM**
  Habit loops, personalized experiences, progress systems, rewards, community, email nurture, re-engagement, churn prediction. AI prevents silent customer loss.

- [ ] **#36 — REPUTATION DEFENSE SYSTEM**
  Monitor Reddit, X/Twitter, Instagram, Reviews, Forums, YouTube, News. Detect negative sentiment, complaints, viral criticism, competitor attacks, misinformation. Escalation playbook.

- [ ] **#37 — CUSTOMER TRUST SYSTEM** ✅ Test Engine (47 tests, 0 bugs)
  Citations, confidence scores, source transparency, explainability, human escalation, refund policies, quality guarantees. High trust = higher retention.

---

## PHASE 5 — SECURITY & RESILIENCE

- [ ] **#38 — SECURITY ARCHITECTURE (Zero Trust)**
  API key protection, secret management, access control, encryption, identity management, data isolation, prompt injection prevention, jailbreak prevention, data poisoning prevention, DDoS protection, supply chain security.

- [ ] **#39 — FRAUD & ABUSE PREVENTION**
  Fake accounts, bots, prompt abuse, API abuse, rate abuse, chargebacks, spam, fake reviews, credential stuffing, fraudulent payments, trial abuse, referral abuse. AI detection + scoring.

- [ ] **#40 — VENDOR REDUNDANCY & EXIT STRATEGY**
  Every vendor: Primary, Secondary, Fallback. Migration plan. Cost comparison. Data portability. Downtime procedure. No single point of failure.

- [ ] **#41 — RED TEAM / FAILURE TESTING**
  Continuous stress tests: prompt injection, API failures, model hallucinations, vendor shutdown, security breaches, ad account bans, reputation attacks, data corruption, cost explosions. Automated resilience testing.

- [ ] **#42 — BLACK SWAN PREPAREDNESS**
  Contingency: Model provider collapse, government regulation, cloud outage, deepfake scandal, payment freeze, PR disaster, security breach, AI vendor shutdown, massive cost spike, data corruption.

- [ ] **#43 — INCIDENT RESPONSE SYSTEM**
  Detection → Triage → Containment → Investigation → Resolution → Post-mortem → Learning. AI + human escalation. Runbooks for every scenario.

- [ ] **#148 — PRIVATE AGENT MESSENGER (Akari)**
  Encrypted ephemeral agent-to-agent channels with zero persistence on the shared bus. One-time tunnels open for sensitive communications (financial transfers, security alerts, HR data) and close immediately after delivery. CFO AI sends "approve wire transfer P0-72X" directly to Payment AI — no bus log, no human intercept, no leak. Configurable per-channel: E2E for sensitive, bus for public chat. Without this: every agent message passes through a shared bus — a single breach exposes all inter-agent communication. Source: Akari Private DM (200★). Priority: Medium-High.

---

## PHASE 6 — DEPARTMENT AI SYSTEM

- [ ] **#44 — DEPARTMENT AI INSTRUCTIONS (System Prompts)** ✅ (2026-07-13 — 43 tests)
  Every department AI gets: Role, mission, goals, KPIs, rules, boundaries, decision authority, escalation logic, risk rules, security rules, spending authority, brand guidelines, evidence standards, approval requirements, failure behavior, learning loop.

- [ ] **#45 — INTER-DEPARTMENT COMMUNICATION SYSTEM** ✅ (2026-07-13 — 61 tests)
  Structured AI-to-AI messaging. Shared memory. Permission boundaries. Audit trails. Prevent context corruption, conflicting actions, duplicate work, infinite loops. CommBus with 3 delivery tiers, WAL-before-send, DLQ/retry, rate limiting, backpressure, heartbeat/zombie detection, ContextManager with conflict detection, MessageRouter (direct/broadcast/dept:/role:). 8 files + routes + bridge.

- [ ] **#46 — AI MISALIGNMENT PREVENTION**
  Safe objective functions. Never "maximize leads" — instead "maximize profitable quality growth while protecting trust, compliance, cost efficiency, reputation." Destructive optimization prevention.

- [ ] **#147 — AGENTIC WORKFLOW VISUAL COMPOSER (Motia)**
  Drag-and-drop workflow chaining built on top of #146. Business users visually connect agent tasks without code — each step is a typed function with input/output schemas. "High-value customer → priority processing → SMS notification" configured in 3 minutes by Operations AI. Without this: workflow changes require Engineering AI to rewrite agent pipelines, 2+ week delays. Source: Motia (3.5K★). Est. savings: $6,500/mo.

---

## PHASE 7 — ADVANCED SYSTEMS

- [ ] **#47 — BUSINESS DIGITAL TWIN (Simulation Engine)**
  AI simulation: Predict revenue changes, cost changes, ad performance, customer churn, growth bottlenecks, infrastructure load, AI cost spikes, market shifts. Simulate before major decisions.

- [ ] **#48 — EXPERIMENTATION ENGINE**
  Controlled A/B testing: Ads, hooks, pricing, landing pages, offers, videos, scripts, funnels, voice styles, features. Small test → Analyze → Confidence threshold → Scale gradually.

- [ ] **#49 — UNIVERSAL QA SYSTEM** ✅ (2026-07-13 — 106 tests, 0 bugs)
  Review: Marketing, videos, UGC, ads, reels, support, AI responses, brand voice, product outputs, code, landing pages, email sequences. Quality scoring. No public output without QA. 10 source files + 1 routes file + 1 test suite. Mounted at `/api/qa`.

- [ ] **#50 — COMPETITIVE INTELLIGENCE SYSTEM**
  Monitor: Pricing, messaging, product updates, ad creatives, viral campaigns, customer complaints, hiring, funding, market signals. Actionable insights only.

- [ ] **#51 — STRATEGIC TIME HORIZON ENGINE**
  30-day operations / 90-day growth / 1-year market position / 3-year moat / 5-year valuation & exit. Prevent short-term thinking.

- [ ] **#52 — REVENUE CONCENTRATION & RESILIENCE MONITOR**
  Track: Revenue concentration, customer concentration, platform dependency, geography dependency, traffic dependency, vendor dependency, product dependency. Monthly stress tests.

- [ ] **#149 — VISUAL BUSINESS APP BUILDER (NocoBase)**
  No-code CRUD app builder as AethOS subsystem. CEO AI describes a dashboard in natural language → AI builds it in 12 minutes with data models, permissions, and workflows pre-built. Plug-in architecture for extensibility. Without this: every new dashboard requires Engineering AI to write full-stack code (3 days, 2 bugs). Source: NocoBase (23K★). Est. savings: $18,000/mo.

---

## PHASE 8 — APP CONNECTION LAYER

- [ ] **#53 — UNIVERSAL APP CONTRACT SYSTEM** ✅ Test Engine (30 tests, 0 bugs)
  Standardized Business Contract Layer. Any app type (voice, SaaS, education, health, agent) translates into universal business events. Plug-and-play product switching.
  
  **Backend**: `server/contract/` — `types.ts` (Zod schemas: AppManifest, AppRegistration, InboundEvent, UniversalEvent, Command, DlqEntry, AppContractConfig, HealthStatus + constants + ID generators), `store.ts` (5 BaseFileStore subclasses: Registry/Events/DLQ/Commands/Config + 15 pure functions), `translator.ts` (translateEvent → UniversalEvent, subscription/support validation, payload size estimation), `receiver.ts` (receiveEvent: rate limit 100/sec/app, idempotency 5min FIFO 10k, API key auth, payload size check), `dispatcher.ts` (dispatchCommand: HTTP to appUrl/__aethos, 5s timeout, exponential backoff, DLQ after 3 retries), `index.ts` (barrel exports). `server/routes/contract.ts` (15 admin endpoints behind founderOnly), `server/routes/ingest.ts` (public POST /ingest/event with API key only).
  
  **Frontend**: `src/components/settings/AppsPage.tsx` (app list + detail panel), `RegisterAppModal.tsx` (registration form), `EventLogTab.tsx` (event history), `CommandCenterTab.tsx` (command dispatch UI), `ApiKeysTab.tsx` (API key management), `AppSettingsPanel.tsx` (app config editor). `src/components/Settings.tsx` — "Apps" tab with AppWindow icon inserted between Growth and Connections. `src/api/client.ts` — `api.contract.*` namespace (15 methods).
  
  **Tests**: `server/contract/__tests__/store.test.ts` (13), `translator.test.ts` (5), `receiver.test.ts` (7), `dispatcher.test.ts` (3), `routes.test.ts` (2), `contract-integration.test.ts` (1 full lifecycle). **All 30 pass, 0 fail.** `tsc --noEmit` clean.

- [ ] **#54 — PRODUCT SWITCH PROTOCOL**
  Archive old → Freeze memory → Reset config → Load new product → Safe learning → Full autonomous. Prevent contamination. No carry-over assumptions.

- [ ] **#55 — PRODUCT INTELLIGENCE ENGINE**
  AI understands: What makes THIS app successful? Core engagement metric, retention, revenue, satisfaction, time-to-value, churn causes, power user behavior, viral behavior.

- [ ] **#56 — BUSINESS CONFIGURATION LAYER**
  Change product without rebuilding company. Config: Product type, revenue target, audience, brand tone, marketing channels, growth strategy, pricing, KPIs, retention strategy, trust system.

- [ ] **#57 — AUTONOMOUS PRODUCT OPTIMIZATION ENGINE**
  Continuously improve the ONE active app: Retention, churn, feature usage, session time, drop-offs, complaints, revenue, engagement, satisfaction, bugs, friction. Founder approval for major changes.

---

## PHASE 9 — FOUNDER SYSTEMS

- [ ] **#58 — FOUNDER OPERATING MODEL**
  Founder role = high leverage only: Strategy, final approvals, high-level decisions, product direction, partnership decisions, vendor hiring, risk approval, capital allocation. Everything else automated.

- [ ] **#59 — AI VOICE INTERFACE + COMMAND CENTER COCKPIT**
  Dual-screen command center: **Left half** — live neural knowledge graph (electric blue, pulsing in real-time, showing agent activity, code relationships, and business entity connections as a force-directed graph). **Right half** — voice interaction panel, default state shows only the voice interface (wave animation, mic button, "tap mic or say hey aethos"). Speak a query → right panel slides open showing 80% query results (metrics, tables, charts, entity details) powered by the graph's intelligence + 20% voice interface at the bottom. The graph on the left animates to highlight relevant nodes as the answer appears. Everything resets to voice-only idle after a few seconds. "What's my revenue today?" → graph pulses revenue node + right panel shows $847K with breakdown. "What's the path from Auth to Database?" → graph traces the hop-by-hop path with animated edges. Speech-to-text → AI processing → Text-to-speech response. Wake word activation ("Hey Aethos"). Works while driving, cooking, exercising. The OS becomes a living intelligence you can *watch think and talk to*. The brain is always alive. Voice is always ready. Results only appear when you speak.

- [ ] **#60 — MOBILE APP (Founder Companion)**
  Push notifications for critical alerts only (incident, revenue drop, security breach, approval needed, kill switch trigger). Quick approve/reject from notification. Glance at key metrics. One-tap voice query. You can't be at your laptop 24/7 — this keeps you connected without being chained to a desk.

- [ ] **#61 — FOUNDER WORKLOAD & BURNOUT PROTECTION**
  Decision filtering: Only high-impact, risky, strategic, financial, reputation decisions reach founder. Priority scoring. Approval batching. Weekly review. Emergency-only interruptions.

- [ ] **#62 — FOUNDER WEEKLY/MONTHLY REVIEW SYSTEM**
  Structured review: Strategy, metrics, risks, opportunities, approvals, learning, next priorities. Not daily firefighting.

- [ ] **#63 — FOUNDER SITUATIONAL AWARENESS SYSTEM**
  You stay in control without drowning in data. Morning briefing (5 min): revenue yesterday, incidents overnight, items needing your decision today, anomalies. Real-time alerts: only emergencies — security breach, cost spike, reputation attack, system failure. Weekly summary (15 min): KPIs, decisions made, decisions needed, risks emerging, AI accountability score. Monthly strategy (1 hour): trends, bottlenecks, opportunities, threats, are we on track? The AI does the work; you stay informed without overwhelm.

---

## PHASE 10 — AGENT INTELLIGENCE & AUTONOMY

- [ ] **#64 — MCP SERVER + CLIENT**
  Every AI tool in the world speaks MCP (Model Context Protocol). AethOS agents use MCP to discover and call ANY external tool instantly — databases, APIs, file systems, SaaS platforms. MCP Server exposes AethOS's internal tools to external AI agents. MCP Client lets AethOS agents consume tools from any MCP server. This is the UNIVERSAL PLUG interface. Without it, every tool integration is custom-built.

- [ ] **#65 — SELF-IMPROVING SKILLS ENGINE**
  Agent completes a task → saves the successful approach as a reusable skill → next time a similar task appears, the agent loads the saved skill and does it faster/better → the skill is shared with other agents. The system compounds in value automatically. Inspired by Hermes Agent's self-improvement loop + MetaGPT's Experience Pool.

- [ ] **#66 — SUBAGENT DELEGATION SYSTEM**
  Main agent spawns child agents to work in parallel. "Analyze 1000 customer reviews" → orchestrator spawns 10 subagents, each analyzing 100 reviews → results merge into a single report. 10x speedup on batch tasks. Hermes + AutoGen pattern.

- [ ] **#67 — SCRIPT INJECTION & PREPROCESSING**
  Python/JS script gathers and preprocesses data → agent REASONS about the structured result. Cheaper (script does mechanical work), better (agent focuses on strategy), safer (validated inputs). Hermes pattern.

- [ ] **#68 — PLUGIN ECOSYSTEM & MARKETPLACE**
  Community and third-party developers build plugins that extend AethOS. Stripe plugin, Shopify plugin, Google Analytics plugin — all built by others, installed in one click. wshobson/agents + OpenClaw + Anthropic pattern.

- [ ] **#69 — LIVE AGENT CANVAS (A2UI)**
  Agent draws interactive UI components inside the chat — refund forms, live charts, data tables, confirmation dialogs. User interacts without leaving the conversation. OpenClaw Live Canvas pattern.

- [ ] **#70 — AGENT PROFILING & OPTIMIZATION**
  Watch every agent action: LLM calls, tool executions, latencies, token usage, costs, errors. Find bottlenecks automatically. Suggest optimizations. Like a fitness tracker for agents. NeMo Toolkit pattern.

- [ ] **#71 — PREDICTION TRIE (AGENT TELEMETRY TREE)**
  Visual map of how agents work — a tree showing every decision branch, API call, and tool use. Predicts future cost: "This agent will cost $47 next month based on current usage patterns." NeMo Toolkit innovation.

- [ ] **#72 — WEBHOOK AUTOMATION ENGINE**
  GitHub push → auto-build. Stripe charge → auto-accounting entry. Form submission → auto-email reply. Events trigger agent workflows automatically. OpenClaw + Hermes event-driven pattern.

- [ ] **#73 — PROMPT CACHE OPTIMIZATION**
  Cache repeated conversation prefixes and system prompts. 90% cost reduction on multi-turn conversations. At $10K/mo API spend → saves $9K. Hermes + NeMo Toolkit pattern.

- [ ] **#74 — EXPERIENCE POOL (SELF-PLAY)**
  Every successful agent action is saved as an "experience." When a similar task arises, the agent reads past experiences to solve it faster. Free compounding improvement. MetaGPT + NeMo pattern.

- [ ] **#75 — ACTIONNODE OUTPUT VALIDATION**
  Define the exact schema/format an agent's output must follow. If output is malformed or misses required sections → auto-retry with error feedback. Never accept garbage from an LLM. MetaGPT structural pattern.

- [ ] **#76 — AGENT PERSONALITY SYSTEM**
  Configurable personality traits (formality, creativity, riskTolerance, verbosity) per agent profile. Engine singleton with CRUD, assignments, prompt influence rendering, export/import, health stats, and runtime config. 5 seed profiles (The Executive, Analyst, Creator, Helper, Guardian). 25 REST endpoints at `/api/agent-personality`. `AgentConfigSchema` has optional `personalityProfileId` wired into seed configs. 59 tests all passing.
  - `server/agents/advanced/personality.ts` — engine + types
  - `server/routes/agent-personality.ts` — 25 Hono routes
  - `server/agents/personality-seeds.ts` — 5 seed profiles
  - `server/agents/agent-config-types.ts` — `personalityProfileId` field added
  - `server/agents/agent-config-seeds.ts` — personality mapping for key agents
  - `server/agents/advanced/__tests__/personality.test.ts` — 59 tests
  - `tasks/plan.md`, `tasks/todo.md` — planning + tracking

- [ ] **#77 — THREE REACT MODES**
  BY_ORDER (routine tasks — execute steps in fixed order, cheapest). REACT (complex tasks — AI decides each step dynamically). PLAN_AND_ACT (projects — plan first, then execute). Different thinking patterns for different tasks. MetaGPT pattern.

- [ ] **#77 — THREE REACT MODES**
  BY_ORDER (routine tasks — execute steps in fixed order, cheapest). REACT (complex tasks — AI decides each step dynamically). PLAN_AND_ACT (projects — plan first, then execute). Different thinking patterns for different tasks. MetaGPT pattern.

- [ ] **#78 — AGENT→AGENT MESSAGE BUS**
  Agents communicate through typed messages, not shared memory. Prevents 99% of data corruption bugs. Like office walkie-talkies — one agent talks, another listens, no one touches each other's desk. AutoGen + MetaGPT pattern.

- [ ] **#79 — INTERVENTIONHANDLER PIPELINE**
  Every agent action passes through middleware: Audit Log (record everything) → Safety Filter (block dangerous content) → Human Approval Gate (pause for review) → Rate Limiter (prevent abuse). Plug-and-play. AutoGen + Warehouse pattern.

- [ ] **#80 — YAML-FIRST AGENT CONFIGURATION**
  Define entire agent workflows in YAML — no code required. Non-technical team members can configure agent behavior, tools, and models. NeMo Toolkit + MetaGPT pattern.

- [ ] **#81 — SKILL STANDARD (SKILL.md)**
  Universal skill format based on Anthropic's official specification. Every AethOS skill follows: SKILL.md (instructions) + assets/ (supporting files) + references/ (deep material). Write once, run on any AI platform. Industry standard.

- [ ] **#82 — SKILL-CREATOR (META-SKILL)**
  A skill that teaches AethOS how to create OTHER skills. Auto-interviews you → drafts the skill → tests it against sample prompts → evaluates quality → improves → repeats until good. Anthropic's meta-skill pattern.

- [ ] **#83 — PROGRESSIVE DISCLOSURE ARCHITECTURE**
  Skills have 3 layers: metadata (always loaded, ~100 tokens), instructions (loaded on activation, ~500-2K tokens), deep material (loaded on demand, unlimited). With 100+ skills, this prevents context window overload. wshobson + Anthropic pattern.

- [ ] **#84 — ADAPTER FRAMEWORK (1→MANY)**
  Write AethOS skills once → auto-adapt to Claude Code, Cursor, OpenCode, Gemini CLI, Copilot. Each adapter rewrites model names, transforms formats, enforces platform limits. Zero rewriting. wshobson pattern.

- [ ] **#136 — MCP SERVER + CLIENT (Production)**
  Enhances #64. Built-in MCP server exposing AethOS internal tools as callable resources. MCP Client with service discovery. Hot-reload tool support. Per-agent MCP permissions (19 blocked patterns, 12 blocked names, 3 blocked capabilities, path traversal prevention). agno pattern. Source: agno (41K★) + 500-Agents.

- [ ] **#137 — SKILLS MARKETPLACE**
  Enhances #65/#81/#82. Central catalog of installable skills. One-click install from catalog. Risk classification (none/safe/critical/offensive). Manifest-driven updates with version tracking. Selective install from multi-skill bundles. Git-subdir external support (install from separate repos). Source: antigravity (42K★) + CowAgent.

- [ ] **#138 — SUBAGENT DELEGATION SYSTEM (agno Teams)**
  Enhances #66. Multi-agent teams with hierarchical orchestration. DAG workflow engine (steps, conditions, loops, parallel branches). Typed HandoffMessage protocol for clean context transfer. Swarm handoff pattern. Source: agno + 500-Agents.

- [ ] **#139 — SCRIPT INJECTION & PREPROCESSING (Self-Extending)**
  Enhances #67. Self-extending tools — agents write and inject helper functions at runtime. Script sandboxing with CPU/memory/timeout limits, filesystem restrictions. Source: browser-use + 500-Agents.

- [ ] **#140 — PLUGIN MARKETPLACE (Git-Subdir)**
  Enhances #68/#109/#110. Install plugins from separate GitHub repos directly — no copying, no forking. Point to a repo subdirectory → native plugin. Risk classification and manifest-driven updates. Source: antigravity + CowAgent.

- [ ] **#141 — WEB BROWSER AGENT** ✅ (2026-07-12)
  CDP-first browser automation (browser-use, 103K★). Agents control real Chrome via DevTools Protocol — click, type, scroll, extract DOM for LLM, screenshot, fill forms. Vision model integration for visual understanding. Headless/headed, remote browser, proxy. Session recording (GIF replay). Self-extending scripts at runtime. Use: web testing, data extraction, form automation, competitor monitoring. Source: browser-use.

- [ ] **#142 — SELF-EVOLUTION SYSTEM (Deep Dream)**
  Nightly self-evolution (CowAgent, 45K★). Reviews ALL agent conversations every 24h. Extracts lessons, identifies failure patterns, discovers improvements. Consolidates short-term memory → long-term. Creates/refines skills from successful patterns. Adjusts suboptimal prompts. Sandboxed — changes diffed and approved before deployment. Full audit trail, one-click rollback. Source: CowAgent.

- [ ] **#143 — AGENT FLEET ORCHESTRATOR**
  Full agent lifecycle management (500-Agents Citadel). Deploy, scale, monitor, heal, retire agents. Auto-scaling by queue depth. Health monitoring with auto-restart. Gradual rollout (10%→50%→100%) with rollback. Version tracking with deployment history. Per-agent CPU/memory/token budgets. Pause/resume lifecycle. Source: 500-Agents (33K★) + agno.

- [ ] **#150 — SUBAGENT REGISTRY + DELEGATION**
  Enhances #66/#138. Domain-specific child agents with isolated context windows. Engineering AI delegates security audit to Security AI, test coverage to QA AI, deploy to DevOps AI — each subagent catches its domain's failure mode. 40% fewer regressions. Subagent Registry manages spawning, context isolation, result gathering, and cleanup. Source: awesome-claude-code-subagents (23K★). Est. savings: $15,000/mo.

- [ ] **#151 — AI ROUTER INFRASTRUCTURE (9Router)**
  Multi-tier LLM fallback with RTK token compression. 3-tier routing (subscription → GLM $0.6/1M → Kiro free) with auto-retry. RTK compresses tool-output tokens by 40%. Caveman mode saves 65% output tokens. Quota tracking per agent. Circuit breakers isolate failing providers. Without this: AethOS burns $6k/month on API calls + agents freeze 45 min/day during rate limits. Source: 9Router (21K★). Est. savings: $8,000/mo.

- [ ] **#152 — MULTI-PROVIDER RESILIENCE (OmniRoute)**
  237-provider mesh as core infrastructure. Every agent auto-routes through 4+ fallback tiers with circuit breakers. Fusion strategy (fan-out to multiple models + judge synthesis) for critical decisions (CFO AI's financial analysis, Security AI's threat assessment). RTK+Caveman stacked compression saves 89% on tool-heavy sessions. Without this: any single provider outage takes down all 20 agents simultaneously. Source: OmniRoute (13K★). Est. savings: $11,800/mo + zero-downtime guarantee.

- [ ] **#153 — KNOWLEDGE GRAPH INTELLIGENCE (Graphify)**
  Codebase-to-knowledge-graph system. Every function, class, import, inheritance edge, and cross-file reference becomes a queryable node. Agents query instead of reading files — `graphify path "AuthMiddleware" "DatabasePool"` returns 3-hop path in 200ms with confidence tags (EXTRACTED vs INFERRED). AST-based for code (zero LLM cost, nothing leaves machine). Auto-rebuilds on git commit. Combined with #59 (Voice Interface) forms the **AethOS Command Center Cockpit** — left half live graph (pulsing electric blue neural network), right half voice + results. Without this: Engineering AI spends 60% of context budget reading files to orient itself. Source: Graphify (80K★). Est. savings: $7,200/mo.

- [ ] **#154 — AUTONOMOUS RESEARCH AGENT (autoresearch)**
  Self-experimentation framework for AethOS agents. Agent writes its own `program.md` defining the experimental space → spawns child research agents → each tests different configurations in parallel → by standup, 50 experiments complete, optimal config deployed. Human writes the hypothesis, AI executes the search. Use cases: pipeline latency optimization, model temperature tuning, chunk strategy A/B tests, caching param optimization. Without this: agents stagnate at local optima, human engineers spend 3+ hours/day on repetitive experimentation. Source: autoresearch (90K★). Est. savings: $24,000/mo.

---

## PHASE 11 — ENTERPRISE SECURITY

- [ ] **#85 — CONTAINER SANDBOX ISOLATION**
  Each agent runs in its own Docker jail cell. One agent compromised → zero access to other agents, host filesystem, or network. Military-grade isolation. NemoClaw + Warehouse pattern.

- [ ] **#86 — NETWORK EGRESS POLICIES**
  Per-agent internet rules. Agent CAN call Stripe API. Agent CANNOT call random websites. Agent CAN call your SaaS API (read-only). Agent CANNOT call internal servers. Whitelist-based, default-deny. NemoClaw pattern.

- [ ] **#87 — SSRF PROTECTION GATEWAY**
  Agents cannot attack your internal infrastructure. Blocks requests to localhost, private IP ranges (10.x, 172.16-31.x, 192.168.x), internal hostnames, and metadata endpoints (169.254.x.x). NemoClaw + Warehouse pattern.

- [ ] **#88 — CREDENTIAL SANITIZATION LAYER**
  API keys, passwords, and tokens NEVER appear in agent logs, memory, conversations, or responses. They are secrets, not text. Automatically detected and redacted. NemoClaw pattern.

- [ ] **#89 — NEMO GUARDRAILS DUAL (88 PATTERNS)**
  88 safety patterns across 5 categories (jailbreak, safety, security, compliance, off-topic). Dual implementation: neural AI detection + pattern matching. If one fails, the other catches it. Zero single points of failure. Warehouse pattern.

- [ ] **#90 — MCP TOOL SECURITY**
  19 blocked tool patterns (Python REPL, shell exec, code execution). 12 blocked tool names. 3 blocked capabilities. Path traversal prevention. Tool allowlist for each agent. Warehouse production pattern.

- [ ] **#91 — AGENT-SCOPED TESTING FRAMEWORK**
  Test every agent in a sandbox BEFORE giving it access to real tools. Runs simulated scenarios, catches dangerous behavior, validates tool permissions. Catches 90% of security incidents. NemoClaw + Warehouse pattern.

- [ ] **#92 — DM PAIRING & IDENTITY VERIFICATION**
  2-factor identity verification for unknown message senders. Prevents social engineering of agents. Challenge-response before executing sensitive actions for unrecognized contacts. OpenClaw pattern.

- [ ] **#93 — SECURITY POSTURE PROFILES**
  One-click switch: Dev (low security, fast iteration), Normal (medium, daily ops), Production (high, locked down), Audit (everything logged, maximum verbosity). Instant between environments. NemoClaw pattern.

- [ ] **#94 — HYBRID RAG WITH EVIDENCE SCORING**
  SQL + Vector + Knowledge Graph hybrid retrieval. Multi-factor confidence scoring: similarity (30%), authority (25%), freshness (20%), cross-reference (15%), diversity (10%). Intelligent query router decides SQL vs Vector vs Hybrid. Warehouse pattern.

- [ ] **#95 — CODE SIGNING CERTIFICATE TRUST**
  Cryptographically signed skills and plugins. Every skill carries a signature proving it came from a trusted author and hasn't been tampered with. NVIDIA enterprise security pattern.

---

## PHASE 12 — QUALITY & PERFORMANCE

- [ ] **#96 — PLUGINEVAL 3-LAYER QUALITY FRAMEWORK**
  Every skill/plugin goes through 3 quality gates: Layer 1 — Static Analysis (<2 sec, free, checks structure/frontmatter/tokens), Layer 2 — LLM Judge (~30 sec, $0.01, evaluates quality on 4 dimensions), Layer 3 — Monte Carlo (~5 min, $0.10, 50 random prompts, measures activation rate and consistency). wshobson pattern.

- [ ] **#97 — AGENT PERFORMANCE PRIMITIVES (APP)**
  Static code analysis that reads agent definitions and automatically determines which steps can run in parallel. Generates optimal execution plans. Like a race team optimizing pit stops. NeMo Toolkit pattern.

- [ ] **#98 — FRAMEWORK-AGNOSTIC EVAL HARNESS**
  Evaluate ANY agent from ANY framework with the same quality metrics. Same scoring, same reporting, same improvements. Works across Claude, OpenAI, Ollama, custom agents. NeMo Toolkit pattern.

- [ ] **#99 — PROFILE → EVALUATE → OPTIMIZE LOOP**
  The improvement cycle: Measure every agent action (latency, cost, tokens) → Score quality output → Auto-find better prompts/models/configs → Measure again. Repeats until good enough. Never stagnant. NeMo Toolkit pattern.

- [ ] **#100 — SQLITE STATE MIGRATION**
  Replace JSON file storage with SQLite. 100x faster reads. Atomic transactions. Multi-agent concurrent access safe. Built-in indexing. Reliable. OpenClaw pattern.

- [ ] **#101 — CONFIGURATION VERSIONING & MIGRATION**
  Config changes auto-migrate. Never break existing state. One-click rollback to any previous configuration. Version history with diffs. OpenClaw + NVIDIA pattern.

- [ ] **#102 — BATCH TRAJECTORY RECORDER**
  Record ALL agent actions — every decision, every API call, every tool use, every thought. Stored as replayable trajectories. Used for debugging, training, audit, and improvement. Like a flight recorder. Hermes + NeMo pattern.

- [ ] **#103 — MEMORY PROVIDER ARCHITECTURE**
  Pluggable memory backends: Vector (for semantic search, current default), SQL (for structured queries), Graph (for relationship mapping), Hybrid (best of all worlds). Hot-swappable at runtime. Hermes pattern.

- [ ] **#104 — PONYTAIL CODE DISCIPLINE (7-RUNG LADDER)**
  Engineering agents must follow the 7-rung code ladder: Rung 1 — Is this needed at all? Rung 2 — Does a solution already exist? Rung 3 — Is there a stdlib function? Rung 4 — Platform built-in? Rung 5 — Light dependency? Rung 6 — Can we do it in one line? Rung 7 — Minimum viable implementation. Benchmark: 54% less code, 22% fewer tokens, 20% cheaper, 100% safe. Ponytail 🐎 proven pattern.

- [ ] **#105 — NATURAL LANGUAGE CRON SCHEDULING**
  "Every Monday at 9am send the weekly report" → automatically creates a cron job. No YAML editing, no config files, no crontab syntax. Natural language → schedule. Hermes pattern.

- [ ] **#106 — DOCUMENT-DRIVEN COLLABORATION**
  Agents hand off work via tracked documents, not real-time messages. Strategy → OKRs → Projects → Tasks → Reports. Each artifact is versioned, reviewed, and approved. No meetings. MetaGPT pattern.

- [ ] **#107 — BENCHMARK-DRIVEN DEVELOPMENT**
  Every feature ships with before/after measurements: LOC, token cost, execution time, safety score. Never guess if something improved. Data-driven decisions. Ponytail methodology.

- [ ] **#108 — GRANULAR OBSERVABILITY METRICS**
  20+ business KPIs monitored continuously. Agent response times, task completion rates, cost per task, safety scores, model quality, user satisfaction. Real-time Grafana-style dashboard. Warehouse pattern.

---

## PHASE 13 — SCALE & PLATFORM

- [ ] **#109 — GIT-SUBDIR EXTERNAL PLUGIN SUPPORT**
  Install plugins from separate GitHub repos directly — no copying code, no forking, no manual merge. Point to a repo subdirectory, and AethOS treats it as a native plugin. Like npm install for AI agents. wshobson pattern.

- [ ] **#110 — SKILLS.SH.JSON CATALOG**
  Schema-validated catalog of all available skills. Categories, descriptions, versions, authors. Browseable, searchable, filterable. The app store for AethOS skills. NVIDIA pattern.

- [ ] **#111 — ROOT-CAUSE FIX DISCIPLINE**
  Engineering AI fixes bugs at the ROOT cause (shared function/module), not the symptom (one caller). One fix prevents 10 downstream bugs. Ponytail proven discipline.

- [ ] **#112 — "PONYTAIL:" ANNOTATION SYSTEM**
  Track intentional shortcuts in code: `// ponytail: skip validation because schema comes from trusted internal API`. Never forget to harden later. Annotations are auditable and time-bounded. Ponytail pattern.

- [ ] **#113 — 3-LEVEL INTENSITY MODE**
  Lite (gentle nudges, minimal refactoring suggestions), Full (standard Ponytail discipline enforced), Ultra (aggressive code reduction, maximum optimization). Per-agent, per-task control. Ponytail pattern.

- [ ] **#114 — TIERED MODEL STRATEGY**
  Five model tiers: Fable (autonomous multi-hour work, opt-in only), Opus (architecture/security/critical decisions), Sonnet (complex reasoning/debugging), Haiku (fast ops/templates/SEO), Inherit (user's default choice). Every task routed to the cheapest adequate tier. wshobson + MetaGPT pattern.

- [ ] **#115 — COMPOSABLE TERMINATION CONDITIONS**
  Agent stop conditions combined like LEGOs: `stop = text_mention("done") OR max_turns(10) OR timeout(300s) AND handoff("human")`. Flexible, predictable agent termination. AutoGen pattern.

- [ ] **#116 — MAKEFILE CI GATES**
  Three standard gates run on every change: `make validate` (structure/frontmatter checks), `make garden` (drift detection — find dead links/stale artifacts), `make smoke-test` (real CLI integration tests). wshobson quality pattern.

- [ ] **#117 — AGENT NAME COLLISION DETECTION**
  Auto-detect when two plugins define the same agent name. Prevents silent overwrites that cause mysterious failures. wshobson plugin safety pattern.

- [ ] **#118 — DOC GARDENER (DRIFT DETECTION)**
  Automated system that finds dead links, stale documentation, orphaned files, outdated references. Keeps the entire system clean and accurate. wshobson pattern.

- [ ] **#119 — NVIDIA ENTERPRISE GOVERNANCE PATTERNS**
  Every skill has: source repo, issue tracker, security policy, designated owner, version pinning, auto-sync pipeline. Enterprise-grade governance for all AethOS skills. NVIDIA pattern.

- [ ] **#120 — CLAUDE CODE PLUGIN MARKETPLACE**
  `/plugin marketplace add aethos` → install any AethOS system in 2 commands. Seamless integration with Claude Code's native plugin system. Anthropic + NVIDIA pattern.

- [ ] **#121 — SWARM HANDOFF PROTOCOL**
  Agents hand off specialized sub-tasks via typed HandoffMessage. Clean transfer of control with context preservation. Orchestrator delegates, sub-agents execute, results flow back. AutoGen pattern.

- [ ] **#122 — GRAPH-BASED OBSERVABILITY**
  Gantt chart visualization of agent execution. See what ran when, for how long, which agents called which tools, where bottlenecks are, how much each step cost. NeMo Toolkit prediction trie visualization.

- [ ] **#123 — MODEL ALIAS MAPPING**
  Abstract model names (opus, sonnet, haiku) automatically map to platform-specific model IDs. Write config once, run on any AI backend without changes. wshobson pattern.

- [ ] **#124 — SYNTHETIC DATA GENERATION**
  Generate high-quality training data from real agent interaction logs. Improve agents with actual usage patterns. Privacy-preserving (all data stays encrypted on your VPS). Hermes + NeMo pattern.

- [ ] **#125 — SELF-HOSTED LANGSTONE/NeMO COMPATIBLE EVAL**
  Run all agent evaluations locally. No external service needed. ALL evaluation data stays on your infrastructure. Compatible with LangSmith and NeMo evaluation formats. NeMo Toolkit pattern.

- [ ] **#144 — PRODUCTION AGENT RUNTIME**
  Full production runtime (agno, 41K★). AgentRuntime class with while-true execution loop, tool call parsing/execution, steering signals (RUN/PAUSE/STOP/RESTART), 6-event streaming protocol (text_delta, thinking_delta, tool_call, tool_result, error, done), concurrent run isolation, max iterations/tool error caps, provider failure handling. Wired into `POST /:id/execute` and `POST /:id/steer` routes. 26 tests covering all best/worst/edge cases. Source: agno.

- [ ] **#145 — PROMPT VERSIONING & TESTING SYSTEM**
  Systematic prompt quality framework (system_prompts_leaks, 53K★). Version-controlled prompt library with semver. Testing harness with automated eval against test cases. A/B test prompts with real agents, measure accuracy/refusal/hallucination/cost/latency. Prompt catalog with search/filter. Dev→staging→production pipeline with approval gates. One-click rollback. Source: system_prompts_leaks.

---

## PHASE 14 — LEGAL & COMPLIANCE

- [ ] **#126 — LEGAL & JURISDICTION SYSTEM (UAE/DUBAI)**
  Company structure, IP ownership, ToS, privacy policy, AI disclosures, customer contracts, GDPR readiness, data handling, cross-border operations, consumer protection, content liability, trademark.

- [ ] **#127 — COMPLIANCE & AI GOVERNANCE FRAMEWORK**
  Permission system, role hierarchy, human override, audit logs, explainability, traceability, approval workflows, accountability, policy enforcement. No rogue AI.

---

## PHASE 15 — EXIT & TRANSITION

- [ ] **#128 — EXIT SCENARIO ENGINE**
  Scenario A: Keep forever. Scenario B: Sell company. Scenario C: Add operators. Scenario D: Franchise/licensing. Scenario E: Acquisition. Design flexibility.

- [ ] **#129 — AI VENDOR UPGRADE PATH**
  Replace AI vendors easily. Add new models. Upgrade systems. Switch providers. Transfer ownership. Sell business. Avoid technical debt.

- [ ] **#130 — END-TO-END MOCKUP VALIDATION**
  Run one full mockup business (all 131 systems configured and operating) to validate every system works correctly end-to-end. Catch all errors, edge cases, broken integrations, and schema issues in a single pass. Fix everything found. Final greenlight before production use.
  **⚠️ REMINDER: After #129 completes, come back and finish #4 — add remaining departments (HR, Legal, Ops, Design, etc.) + their full SOP catalogs. Phase 1 built only 18 SOPs across 5 depts.**
  **⚠️ REMINDER #2: Fix remaining 5 SOP Engine production gaps during this mockup: (1) alerts beyond UI (email/SMS), (2) step rollback on failure, (3) dry-run mode for testing, (4) pause/resume mid-execution, (5) SOP variables ({{customer_name}} etc.)**

- [ ] **#131 — THE BUSINESS OS BIBLE (Complete System Playbook)**
  ✅ **DELIVERED** — See `docs/architecture/THE_BUSINESS_OS_BIBLE.md`
  
  One exhaustive document — the single source of truth for everything. Covers all 131 systems in order, from scratch to advanced, with:
  - Plain language explanations (15-year-old readable) + full technical depth (CTO-grade)
  - Every system: purpose, architecture, data flow, schema, API endpoints, encryption, dependencies
  - Setup instructions: prerequisites, install, configure, verify — step by step from zero
  - Every agent prompt, context source, model assignment, temperature setting
  - Every API route with request/response schema
  - Every database table and relation
  - Every env var with example values
  - Every backup/restore procedure
  - Decision trees + troubleshooting per system
  - Architecture diagrams (Mermaid)
  - Chapter-by-chapter, phase-by-phase organization mirroring the build order
  - Literally nothing missing — the Bible of AethOS
  
  **Contents (39 sections across 8 parts):**
  - Part 0: Prologue — Story, Philosophy, JARVIS's Honest Opinion, How to Read, 30,000-Foot View
  - Part 1: Foundation (Phase 1) — Hardware, Software Stack, Server Setup, Security Architecture, Data Directory
  - Part 2: Intelligence (Phase 2) — 38 AI Agents, model assignments, daily budgets, Trust L1→L5, Accountability Score 0-10, $1B Valuation Engine, Knowledge System
  - Part 3: Governance & Control — Permissions 25×6 Matrix, 73 Policy Rules, Approval L1/L2/L3, Kill Switch
  - Part 4: Agents & Automation — Department AI, Inter-Agent Communication, SOP Engine (17 seed SOPs), MCP Integration
  - Part 5: Security & Resilience — Incident Response, Backup/Disaster Recovery with zero-loss replay
  - Part 6: Legal & Exit — Dubai free zones, Exit scenarios, End-to-end mockup, Founder Insurance
  - Part 7: Founder Operations — Daily routine, Month 1 checklist day-by-day, Monthly budget $65-$5,290, Monitoring, Troubleshooting
  - Appendix — Full API reference, Env vars, Mermaid diagrams, Commands, 145-system roadmap

- [ ] **#150 — GITHUB MCP SERVER INTEGRATION**
  Full GitHub MCP server coverage (31K★, official github/github-mcp-server v1.5.0, 20 tool sets). Connect Business OS agents to every major GitHub API: issue/PR management (CRUD, search, assign, comment), code browsing (read/search/compare files), Actions CI/CD (list workflows, trigger runs, get job logs, monitor artifacts), Dependabot alerts (list/get dependency vulnerabilities), Code Scanning SAST (list/get code scanning alerts), Secret Scanning (list/get secret protection alerts), Security Advisories (list/get CVEs), Discussions (list/get/create), Notifications (list/mark read), Labels (CRUD), Projects (beta boards), Stargazers (list/get community analytics), Gists (CRUD), Git API (low-level blobs/trees/refs/commits), User/Team/Org context (get_me, get_teams, get_team_members, org members/repos), Copilot agent bridge (assign copilot agent to issues → auto branches → auto PRs, request copilot code review). Remote server support with OAuth + PAT authentication, toolset granularity (enable/disable specific tool groups), read-only mode, lockdown mode (hide public issue details), insiders/feature-preview mode. GitHub Enterprise Server + ghe.com support. Run locally via Docker (`ghcr.io/github/github-mcp-server`) or connect to hosted remote (`https://api.githubcopilot.com/mcp/`). Without this: Business OS agents cannot natively operate any GitHub feature — every issue, PR, CI run, security alert, notification, or team operation requires manual human action. Source: [github/github-mcp-server](https://github.com/github/github-mcp-server).

- [ ] **#151 — VERCEL MCP DEPLOYMENT INTEGRATION**
  Full Vercel deployment lifecycle management via MCP. List, inspect, promote, cancel, and rollback deployments. Environment variables CRUD across preview and production environments. Query project metadata and custom domain configuration. Stream deployment and runtime logs for error diagnosis and debugging. Deploy custom MCP servers on Vercel Functions with OAuth, auto-scaling, and static URLs — run any MCP server as a serverless endpoint without managing containers. Read-write interface to Vercel REST API using personal access tokens. Pairs with GitHub MCP Server (#150) for end-to-end CI/CD from agent sessions: GitHub creates PRs → Vercel auto-deploys preview → agent promotes to production → agent monitors logs for errors. Without this: deployments, rollbacks, environment variable changes, and log debugging are manual Vercel dashboard operations — agents have zero visibility into the deployment pipeline. Source: [@vercel/mcp-adapter](https://vercel.com/docs/agent-resources/vercel-mcp), [vercel-labs/mcp-on-vercel](https://github.com/vercel-labs/mcp-on-vercel).

---

---

> Process: Build one → Update this file (mark [ ]) → Update tracking files → Ask approval for next → Move on.
> Founder approval required before each build.
