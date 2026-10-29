# AethOS — Business OS: Technical Deep-Dive

> Audience: engineers who can read TypeScript, run a server, and reason about distributed systems.
> Companion file: `exit.md` (non-technical explainer). Source of truth: `README.md`, `docs/architecture/THE_BUSINESS_OS_BIBLE.md`, `memory/PROJECT_MEMORY.md`, `.opencode/BUILD_STATUS.md`.

---

## 1. What It Is (One Paragraph)

AethOS is a **self-hosted, single-founder, multi-agent business operating system**: 38 role-scoped AI agents across 5 departments (Executive/Finance, Security/Risk, Engineering/Product, Marketing/Growth, Sales/Support) that execute business operations autonomously behind a **governance + policy + trust** enforcement stack. It exposes one React dashboard (5-min/day founder review), one Hono API layer under Fortress middleware, and a Universal App Contract so external apps can be registered, ingested (webhooks), commanded (retry + DLQ), and operated end-to-end (marketing → acquisition → revenue → support → safety → feedback). Data plane is local-first (`~/.business-os/`, AES-256-GCM at rest); AI providers are stateless, swappable adapters.

---

## 2. Architecture (Current)

```text
FOUNDER (5 min/day approvals)
        │
        ▼
DASHBOARD (React 19 + Vite 6 + Tailwind 4, :5173)
  14 widgets · Approvals · Kill switches · Security · FinOps
        │  /api/* (proxied)
        ▼
API LAYER (Hono 4 + Zod 4, :3001)
  Fortress middleware on ALL /api/*:
    - 30 req/min/IP, 1h auto-ban, failures return 404
    - X-Founder-Key (timingSafeEqual) + optional IP allowlist
    - Optional HMAC-SHA256 request signing (±300s)
  30+ route modules · Zod I/O validation · error boundaries
        │
        ▼
38 AI AGENTS (Orchestrator → Dept Head → Worker)
  Exec-Ops · Sec-Risk · Engineering · Marketing · Sales
        │
        ▼
INFRASTRUCTURE
  MCP server/client · Workflow orchestrator (YAML DAGs, cron, DLQ, checkpoints)
  Inter-agent bus (3 delivery tiers, rate limit, DLQ) · Event bus (pub/sub, replay)
  3-tier memory (working LRU 30min / episodic JSONL 90d / semantic facts + contradiction detect)
  Policy engine (60 seeded rules: 37 block / 21 warn / 2 log) · Governance (26-action matrix, budgets, audit)
  Trust graduation L1→L5 + Accountability 0–10 · Hallucination pipeline (10 stages)
  Cost optimizer (5 layers, 94% reduction: $5,643 → $340/mo) · QA gate (8 checks, 4 actions)
  Kill switches (per-agent, 4 auto-triggers, circuit-breaker resurrection)
  Observability (OTel OTLP export, Prometheus, JSON logs w/ rotation)
  Backup (AES-256-GCM .bos-backup, SHA-256 verify, 30-file FIFO) + operation journal (20K cap, replay)
        │
        ▼
STORAGE: ~/.business-os/ (config|data|keys chmod 600|knowledge|logs|backups)
AI PROVIDERS (stateless): Anthropic · OpenAI · Gemini · custom OpenAI-compatible (runtime-registered)
```

Runtime: **Bun 1.3** (`bun server/index.ts`, ~45× faster startup than tsx fallback). DB: JSON files today; Drizzle + Postgres/Supabase optional; **SQLite migration planned (#100)** for concurrent-write safety.

---

## 3. End-to-End Flow: App Connect → Autonomous Operation

1. **Register** — app manifest via Universal App Contract (`server/contract/`). Public ingestion endpoint, API-key auth.
2. **Ingest** — inbound webhooks normalized onto the event bus (`server/events/`: pub/sub, rate limit, DLQ 500 cap, replay).
3. **Decide** — orchestrator routes to dept agents; approval classifier triages auto-approve / founder-required / escalate (`server/approval/` + `server/priority/`).
4. **Act** — agents execute via tools/MCP/browser with per-agent budgets; commands dispatch with retry + DLQ (`server/contract/`, `server/mcp/`, `server/browser/` Playwright pool).
5. **Govern** — every action evaluated against policy engine + permission matrix + trust level; violations logged (10K cap), spend enforced (`server/policy/`, `server/governance/`, `server/trust/`).
6. **Verify** — QA gate (brand, spelling, accuracy, safety, context, consistency, compliance, tone) → approve/rewrite/quarantine/block; hallucinations filtered by 10-stage pipeline; customer trust pipeline scores citations (`server/qa/`, `server/hallucination/`, `server/trust-customer/`).
7. **Learn** — outcomes → episodic journal + semantic facts + accountability scores + approval-training examples → trust graduation (`server/memory/`, `server/department-instructions/` XML prompt compiler, versioned deploys w/ rollback).
8. **Observe & recover** — dashboard aggregator + anomaly detection, OTel traces, Prometheus metrics; backups + journal replay = zero-loss restore (`server/dashboard/`, `server/observability/`, `server/backup/`).

Net effect: connected apps get acquisition (`server/acquisition/`: budget alloc, channel eval w/ autokill, attribution), psychology-driven messaging (`server/psyche-engine/`), monetization tracking, 24/7 support, safety, and feedback loops — with the founder only handling threshold-crossing exceptions.

---

## 4. Feature Inventory (Shipped)

| Layer | Systems (all tested) |
|-------|----------------------|
| Foundation | Data sovereignty, settings, backup/DR, SOP engine (17 seeds), governance, priority, events, dashboard (14 widgets), policy, approvals |
| Intelligence | Trust graduation, accountability, $1B valuation engine, knowledge (BM25+entity+recency), cost optimizer, sandbox learning, hallucination prevention, model eval lab, 3-tier memory, observability, workflow orchestrator, OTel |
| Operations | Kill switch (+ auto-triggers), cron/loop workers, 24/7 tests |
| Growth | Customer trust (4-stage), psychology engine (13 objections, 9 triggers, churn signals), acquisition engine |
| Dept AI | Handbook compiler (18 Zod sections), inter-dept comms |
| Advanced | Universal QA |
| App link | Universal App Contract |
| Agent intel | MCP server/client (3-layer blocklist), browser agent (6 tools), orchestrator, team templates, A/B testing |
| Exit | Business OS Bible |

**Status: 45/156 systems (~28.8%), ~1,587+ tests, 66 prod bugs fixed.** Remaining 111 span Phases 3–15 (comms hub, tasks, unit economics, zero-trust, fraud, incident response, digital twin, experimentation, product intel, voice/mobile, enterprise security, scale-out, legal/compliance, exit tooling).

---

## 5. Advantages (Quantified)

- **Cost:** 5-layer optimization (budgets → model router → prompt cache → 10K response cache → enforcement) = **94% AI spend cut**; replaces ~$750/mo SaaS stack with $10–40/mo VPS.
- **Sovereignty:** local-first encrypted data plane; providers see only in-flight query/response; one-config provider swap (zero lock-in); self-contained restorable backups.
- **Safety:** L1→L5 trust gating (weeks to earn, instant revoke), 73-rule policy override, 4-trigger kill switch + resurrection breaker, 26-action RBAC, audit trails.
- **Correctness:** 10-stage hallucination pipeline, 8-check QA gate, 4-mode transparency + citation gate, dual-mode store with journaling.
- **Operability:** single dashboard, approval queue with undo windows, OTel + Prometheus + rotated JSON logs, cross-platform installers + smoke tests.
- **Moat:** 156-system scope + policy/trust/governance co-design; each subsystem is replaceable, the *composition* is the moat.

---

## 6. Staffing & Founder Ops

- **Headcount to operate: 1** (founder) + 38 agents. No NOC, no support rotation.
- **Daily:** 5-min review — revenue/ops deltas, anomaly alerts, approval queue (contracts >$10K, escalations, policy hits), trust/budget deltas.
- **Weekly (30 min):** reallocate acquisition budgets, review autokilled channels, verify backup integrity, tune thresholds.
- **Humans still needed (external):** licensed counsel for litigation, CPA for statutory filings — everything operational stays in-system.

---

## 7. Worst-Case Matrix

| Threat | Detection | Mitigation (system) |
|--------|-----------|---------------------|
| Rogue/mistaken agent | Accountability score drop, anomaly detectors | Trust demotion to L1 read-only; policy block; per-agent kill; incident record |
| Mass-action misfire | Rate limits, budget caps, QA gate | DLQ + autokill; undo window; circuit breaker |
| External breach attempt | Fortress 404-masking, rate ban, IP allowlist, HMAC | No route disclosure; 1h auto-ban; encrypted keystore (chmod 600, memory-zeroing) |
| AI cost explosion | Per-agent/day caps, FinOps alerts | Pause + founder alarm; model router downgrades to Haiku/mini |
| Host loss | Backup FIFO + journal | Restore `.bos-backup` (AES-256-GCM, SHA-256) + journal replay → zero-loss |
| Accidental delete | Operation journal (20K, hashed) | Pre-restore snapshot + replay |
| Support flood | Queue + prioritization | Auto-resolve standard intents; escalate only true exceptions |
| Wasted ad spend | Channel eval + attribution | Autokill losers; reallocate to winners; flood protection |
| Hallucinated claims | 10-stage verification | Block or flag unverified; citation statuses |
| Founder unavailable | Threshold-gated autonomy | Steady-state continues; novel decisions queue |
| Provider outage | Health checks | One-value provider switch; per-agent model overrides |

Known gaps to close before production-at-scale: SQLite migration (#100, concurrent-write safety), 2 API mismatches (`connections.retry` path, `knowledge.get(id)` handler), agent-runtime auto-recording into health/analytics.

---

## 8. Instructing an AI Builder (Goal Spec to Copy-Paste)

```text
Build a self-hosted BUSINESS OS (not SaaS, not a chatbot wrapper):

NON-NEGOTIABLES:
1. DATA SOVEREIGNTY: local-first data plane, AES-256-GCM at rest, encrypted
   backups with integrity hashes. AI providers are stateless adapters behind
   one interface; switching = one config value, zero migration.
2. EARNED TRUST: agents boot at L1 read-only. Autonomy unlocks only via
   tracked accurate history (score 0-10). Instant revocation + per-agent kill
   switch + global stop. Policy engine overrides everything.
3. ZERO LOCK-IN: self-contained backups restorable anywhere; no proprietary
   data formats holding the business hostage.

SCOPE (thin vertical slices, one system at a time):
App Contract (manifest register, webhook ingest, command dispatch w/ retry+DLQ)
→ event bus (pub/sub, DLQ, replay) → approval triage (auto/founder/escalate)
→ 5 dept agent teams w/ budgets → policy+permission evaluation on every action
→ QA gate + hallucination filter → memory (working/episodic/semantic) + trust
scoring → dashboard (revenue, ops, alerts, trust, budget, backup) → backup+journal.

ACCEPTANCE PER SYSTEM: Zod-validated I/O, ≥90% test coverage of new paths,
no regressions (full suite green), documented worst-case handling, founder
approval required for spend/destructive/external-communication actions.

START by repeating the goal in 5 lines, then propose slice #1 with interfaces
and tests. Never build big-bang; never skip the trust/policy slice.
```

---

## 9. Commercial Note (1 Paragraph)

Operating profit ramps with connected-app revenue (materials: VPS + AI inference + tooling; Dubai: 0% personal income tax, 9% corporate tax above ~AED 375K — confirm with counsel; this is not tax advice). Realistic 3-year operator take-home is low-six-figures on owned apps; the outsized return is an exit ($30M–$75M range, $50M target) to a strategic buyer (CRM/automation/hyperscaler) or PE, priced on ARR multiple + category moat + 100% founder equity. Exit requires: 156/156 shipped, production hardening (SQLite, bug fixes, runtime recording), paying users, and clean audit/backup story.

---

*Definition of done per change: tests pass, no regressions, runtime-verified behavior, docs updated.*
