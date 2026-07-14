# AethOS — Self-Sovereign AI Operating System

> **38 AI agents. One founder. Zero vendor lock-in.**

A self-hosted AI operating system that runs your entire company autonomously. 38 specialized AI agents across 5 departments execute your operations — engineering, marketing, sales, finance, security — while you review ~5 minutes of top decisions per day.

---

## Capabilities

| Layer | What It Does |
|-------|-------------|
| **38 AI Agents** | 5 departments: Executive & Finance, Security & Risk, Engineering & Product, Marketing & Growth, Sales & Intelligence. Each agent has a role, tools, autonomy level, and department head. |
| **Agentic Workflows** | YAML-defined DAGs with triggers, retry, DLQ, checkpoint save/restore, cascade failure handling, cron scheduling. |
| **Inter-Agent Communication** | Production message bus with 3 delivery tiers (at-most-once / at-least-once / exactly-once), rate limiting, dead letter queues, context management. |
| **MCP Protocol** | Built-in MCP server + client. Consume external MCP tools; expose AethOS internal tools as MCP resources. Hot-reload config watcher. Per-agent permissions with 3-layer security blocklist. |
| **Universal App Contract** | Register any SaaS app via manifest. Ingest webhooks, dispatch commands with retry+DLQ, manage lifecycle. Public ingestion endpoint with API key auth. |
| **Web Browser Agent** | Playwright-based browser engine with 6 MCP tools (navigate, click, type, screenshot, get_content, scroll). Session pool with idle timeout. URL security validation. Graceful degradation when Chromium unavailable. |
| **5-Layer AI Cost Optimization** | Smart token budgets + model router (Anthropic/OpenAI/DeepSeek/Zhipu) + prompt caching + 10K-entry response cache + budget enforcement. **94% cost reduction ($5,643 → $340/mo).** |
| **Custom Provider System** | Add any OpenAI-compatible provider at runtime via UI (baseUrl + API key + custom pricing). Per-agent model overrides. |
| **3-Tier AI Memory** | Working memory (LRU cache, 30min TTL), episodic memory (JSONL journal, 90-day archive), semantic memory (fact store with contradiction detection). Hybrid BM25+entity+recency retrieval. |
| **Fortress Security** | AES-256-GCM encrypted keystore. Master key HMAC authentication. Rate limiting (30/min). IP allowlist. Request signing. All endpoints return 404 to hide existence from attackers. |
| **Human Approval Workflow** | Classifier routes decisions to auto-approve / require founder / escalate. Priority-ordered queue. Undo with configurable window. |
| **Policy Engine** | 60 seed policies across 9 categories. 37 block, 21 warn, 2 log. Evaluation engine with block/warn/pass actions. |
| **Governance & Permissions** | Permission matrix with 26 actions. Budget enforcement with per-agent caps. Audit trail. |
| **Customer Trust System** | 4-stage pipeline: scorer (source reliability x recency x precision) -> citation (3 statuses) -> transparency (4 modes) -> gate. Emergency override. |
| **Customer Psychology Engine** | 13-category objection analysis, 9-framework trigger identification, segment clustering, churn prediction (5 signal types). |
| **Customer Acquisition Engine** | Budget allocation, channel evaluation with autokill, campaign lifecycle, creative analysis, linear attribution, flood protection. |
| **Universal QA System** | 8 check types (brand voice, spelling, accuracy, safety, context, consistency, compliance, tone). Weighted scoring. 4-action gate (approve/rewrite/quarantine/block). |
| **Self-Learning Sandbox** | Observations, hypothesis generation, safe runner, cost tracking, orchestrated learning loops. |
| **Hallucination Prevention** | 10-component pipeline: intent classification, risk detection, claim extraction, RAG retrieval, evidence verification, multi-model verification, safety validation, citation, feedback. |
| **Growth Architect** | $1B valuation engine. Milestone tracking (Seed -> IPO). ARR x multiple formula with growth/retention/margin adjustment. |
| **Department AI Instructions** | Employee handbook system for all 38 agents. 18 Zod-validated sections. XML prompt compiler. Versioned deployment with rollback. |
| **Kill Switch System** | Per-agent kill with rate limiting, auto-trigger on anomalies (cost spike, error flood, hallucination burst), circuit breaker resurrection, incident tracking. |
| **Event System** | Universal event bus with publish/subscribe, dead letter queue, replay. |
| **Observability** | OpenTelemetry integration (OTLP HTTP export). Prometheus metrics (per-agent counters/histograms). Trace correlation. Structured JSON logging with rotation. |
| **Installer Suite** | Cross-platform installers (bash + PowerShell + Node.js setup.mjs). Uninstallers. Smoke tests. |

---

## Systems Built

**32 of 156 systems shipped** across 15 phases + addendum. ~1,510 automated tests. 65+ production bugs caught and fixed.

| Phase | Systems | Status |
|-------|---------|--------|
| 1 — Foundation | Data Sovereignty, Settings, Backup, SOP, Governance, Priority, Events, Dashboard, Policy, Approvals | ✅ 10/10 |
| 2 — Intelligence | Trust Graduation, Accountability, $1B Valuation, Knowledge, Cost Optimization, Sandbox, Hallucination Prevention, Model Eval Lab, AI Memory, Observability, Workflow Orchestrator | ✅ 11/11 |
| 3 — Operations | Financial Safety (via Cost Opt) | 1/11 |
| 4 — Growth | Trust, Psychology, Acquisition | ✅ 3/6 |
| 5 — Security | — | 0/6 |
| 6 — Department AI | Dept Instructions, Inter-Dept Comms | ✅ 2/2 |
| 7 — Advanced | QA | ✅ 1/6 |
| 8 — App Connection | Universal App Contract | ✅ 1/1 |
| 9 — Founder Systems | — | 0/6 |
| 10 — Agent Intelligence | MCP, Browser Agent, Workflow Orchestrator | ✅ 3/22 |
| 15 — Exit & Transition | Business OS Bible | ✅ 1/4 |

---

## Quick Start

```bash
# 1. Install
npm install

# 2. Generate master key
openssl rand -hex 32   # prefix output with: sk_fnd_

# 3. Configure
cp .env.example .env.local
# Edit .env.local: FOUNDER_MASTER_KEY + VITE_FOUNDER_KEY

# 4. Run (dev)
npx tsx server/index.ts   # Backend :3001
npm run dev                # Frontend :5173

# Or use the installer
node scripts/setup.mjs
```

---

## Architecture

```
                         FOUNDER (~5 min/day review)
                              │
                              ▼
┌──────────────────────────────────────────────────────────────┐
│                    DASHBOARD (React 19 :5173)                 │
│  14 widgets · Approvals · Kill Switches · Security · FinOps  │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│                 API LAYER (Hono :3001)                        │
│  Fortress Middleware (all /api/*)                             │
│  30+ route modules · Zod validation · Error boundaries       │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│                   38 AI AGENTS                                │
│                                                               │
│  👑 EXECUTIVE       🛡️ SECURITY       ⚙️ ENGINEERING        │
│  ├ CEO AI           ├ Security AI     ├ Engineering AI       │
│  ├ CFO AI           ├ Risk AI         ├ Infrastructure AI    │
│  ├ CTO AI           ├ Compliance AI   ├ QA AI                │
│  ├ FinOps AI        ├ Incident AI     ├ Model Eval AI        │
│  ├ Vendor AI        ├ Legal AI        ├ Product AI           │
│  └ Growth Architect └─────────────────└ Data AI              │
│                                                               │
│  📈 MARKETING       🤝 SALES & SUPPORT                       │
│  ├ Marketing AI     ├ Sales AI                                │
│  ├ Content AI       ├ Customer AI                             │
│  ├ Social Media AI  ├ Research AI                             │
│  ├ Creative AI      ├ Competitive Intel AI                    │
│  ├ Reputation AI    ├ Knowledge AI                            │
│  ├ Psyche Architect └──────────────────────────────────────── │
│  ├ AI Influencer                                              │
│  └ Analytics AI                                               │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│                    INFRASTRUCTURE                             │
│                                                               │
│  MCP Server/Client     Workflow Orchestrator  Event Bus       │
│  Universal App Contract   Web Browser Agent   Kill Switches   │
│  Memory (3-tier)          Policy Engine       Governance      │
│  Hallucination Prevention  Trust System       QA System       │
│  Cost Optimization (5-layer)  Backup          OTel Tracing    │
│                                                               │
│  STORAGE: ~/.business-os/ (local) · Supabase (optional)      │
│  AI PROVIDERS: Anthropic · OpenAI · Gemini · Custom           │
└──────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```
├── server/
│   ├── index.ts              # Entry point, mounts all routes
│   ├── ai/                   # Provider adapters + cost optimization
│   ├── middleware/           # Fortress auth, rate limiter
│   ├── routes/               # 30+ route modules
│   ├── dashboard/            # Aggregation engine, 14 widgets
│   ├── contract/             # Universal App Contract System
│   ├── mcp/                  # MCP server + client
│   ├── orchestrator/         # Agentic workflow DAG engine
│   ├── browser/              # Web browser agent
│   ├── comm/                 # Inter-agent communication bus
│   ├── memory/               # 3-tier AI memory system
│   ├── trust/                # Agent trust graduation
│   ├── trust-customer/       # Customer trust pipeline
│   ├── psyche-engine/        # Customer psychology engine
│   ├── acquisition/          # Customer acquisition engine
│   ├── qa/                   # Universal QA system
│   ├── knowledge/            # Business brain (vector + BM25)
│   ├── hallucination/        # Hallucination prevention
│   ├── growth/               # $1B valuation engine
│   ├── sandbox/              # Self-learning sandbox
│   ├── sop/                  # SOP engine
│   ├── governance/           # Permission matrix, budgets
│   ├── priority/             # Decision priority system
│   ├── events/               # Universal event bus
│   ├── approval/             # Human approval workflow
│   ├── policy/               # AI policy engine
│   ├── backup/               # Backup + disaster recovery
│   ├── department-instructions/ # Employee handbook for AI agents
│   ├── kill-switch/          # Kill switch system
│   ├── observability/        # OTel tracing, metrics, logging
│   ├── prompts/              # Production system prompts
│   ├── lib/                  # ApiError, BaseFileStore, FileLock
│   ├── config.ts             # Data directory management
│   ├── keystore.ts           # AES-256-GCM encrypted key vault
│   ├── store.ts              # In-memory + Supabase dual-mode
│   └── db/                   # Drizzle ORM + Supabase
├── src/
│   ├── components/           # React components (dashboard widgets, settings, etc.)
│   ├── api/client.ts         # Typed API client
│   └── context/OrgContext.tsx
├── scripts/
│   ├── install.sh            # Linux/macOS installer
│   ├── install.ps1           # Windows installer
│   ├── setup.mjs             # Cross-platform setup wizard
│   ├── uninstall.sh          # Linux/macOS uninstaller
│   └── uninstall.ps1         # Windows uninstaller
├── docs/
│   ├── architecture/         # System playbook, gap analysis
│   ├── deployment/           # Deployment guides
│   └── ops/                  # Testing, bug fixing, audit
├── memory/                   # Project memory (build plans, roadmap)
└── .opencode/                # Build status, checklists, session context
```

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Frontend dev server (:5173) |
| `npm run server` | Backend API server (:3001) |
| `npm run dev:all` | Both concurrently |
| `npm run build` | Production build |
| `npm run lint` | TypeScript type check |
| `npm test` | Run all test suites |
| `node scripts/setup.mjs` | Interactive setup wizard |

---

## Security

- **API keys** never in env vars or code — encrypted with AES-256-GCM in `~/.business-os/keys/`
- **Fortress middleware** wraps every API route — returns 404 to hide existence from attackers
- **Rate limiting** per IP (30/min), auto-ban for 1 hour on exceed
- **IP allowlist** restricts access to trusted networks
- **Optional HMAC-SHA256 request signing** with timestamp verification (±300s)
- **Secrets zeroed** in memory on delete/clear — no dangling references
- **Path traversal guards** on all file operations — reject `..`, `/`, `\`
- **MCP security blocklist** — 12 blocked tool names, 19 blocked regex patterns, 3 blocked capabilities

---

## Data Sovereignty

All data lives on your machine at `~/.business-os/`. No cloud required. AI providers (Anthropic, OpenAI, Gemini) are stateless API endpoints — they never see your business data, only isolated API calls.

```
~/.business-os/
├── config/       # Settings, defaults
├── keys/         # AES-256-GCM encrypted API key vault
├── data/         # Dashboard snapshots, manual data
├── vectors/      # Embedding storage (future RAG)
├── logs/         # Runtime logs with rotation
└── backups/      # Daily encrypted snapshots
```

---

## Learn More

- **Build Progress:** `.opencode/BUILD_STATUS.md`
- **Architecture Decisions:** `memory/PROJECT_MEMORY.md`
- **Roadmap:** `memory/ROADMAP_4MONTH.md`
- **System Playbook:** `docs/architecture/THE_BUSINESS_OS_BIBLE.md`
- **Testing Guide:** `docs/ops/TESTING_MEMORY.md`

**Built for founders who want AI power without vendor chains.**
