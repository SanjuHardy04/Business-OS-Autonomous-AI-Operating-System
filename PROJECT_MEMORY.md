# PROJECT MEMORY — Autonomous AI Business Operating System

> **Purpose:** Absolute single source of truth. Any future AI agent reads this file once and understands the entire project from scratch — no re-explanation needed.

---

## 1. PROJECT IDENTITY

**Name:** Business OS — Autonomous AI Business Operating System
**Repository Folder:** `support-analytics-dashboard`
**Physical Location:** `/mnt/d/Projects/Business OS — Autonomous AI Operating System` (WSL mount of `D:\Projects\Business OS — Autonomous AI Operating System`)
**Founder:** Single person (Boss), Dubai, UAE
**Environment:** Windows 11 → WSL 2 (Ubuntu/Debian) → Node 24 + tsx

### What This Project IS

Business OS is **not a SaaS product**. It is an **AI operating system that runs one person's SaaS business autonomously**.

You build or have a SaaS product (any app with customers) → connect its dashboard/API to Business OS → 30+ AI agents read customer data, revenue, feedback, bugs, logs — then automatically fix bugs, reply to support tickets, run marketing campaigns, write code, deploy updates, track finances, and make operational decisions. The founder reviews ~5 minutes of top decisions per day and approves critical actions. Everything else runs autonomously.

### What This Project IS NOT

- NOT a SaaS platform you sell to others
- NOT a multi-tenant product
- NOT a demo or prototype
- NOT a traditional dashboard that only shows data

### Key Identity Rules

1. **One founder, one laptop, one active product at a time** — Business OS is designed to run exactly ONE SaaS product per instance
2. **Local-first** — ALL business data stays on local disk (`~/.business-os/`). AI providers (Anthropic, OpenAI, Gemini) are stateless API endpoints — they never store business memory
3. **30+ AI agents work together like a company** — each agent has a department, role, tools, and autonomy level
4. **The founder steers, the agents execute** — agents make decisions within their autonomy level, escalate when needed

---

## 2. TECH STACK

| Layer | Technology | Version | Notes |
|---|---|---|---|
| **Frontend** | React | 19 | Single-page dashboard |
| **Build Tool** | Vite | 6.4 | Dev server on :5173 |
| **Styling** | Tailwind CSS | 4.1 | CSS-first config |
| **UI Components** | shadcn/ui + Radix | latest | Copy-paste components |
| **Animations** | Motion (Framer) | 12 | Micro-interactions |
| **Charts** | Recharts | 3.8 | Sparklines & widgets |
| **Icons** | Lucide React | 0.546 | Tree-shakeable |
| **Backend** | Hono | 4.12 | Fast HTTP framework |
| **Runtime** | tsx (Node 24) | 4.21 | TypeScript execution |
| **Validation** | Zod | 4.4 | ALL inputs validated |
| **Storage** | JSON files + In-memory | — | `~/.business-os/` |
| **Fallback DB** | Supabase (Postgres) | — | Only when configured |
| **Encryption** | AES-256-GCM | — | For API key vault |
| **Language** | TypeScript | 5.8 | Strict mode |
| **Package Manager** | npm | — | Boss runs installs manually |

### Dev Environment (CRITICAL — READ THIS)

- **Main OS: Windows 11.** Terminal runs inside **WSL 2** (Ubuntu via `wsl.exe`)
- All `npm install` commands must be output for Boss to paste into Windows/WSL terminal — NEVER run them yourself
- `cross-env BUN_DEV=0 tsx server/index.ts` — Node.js ESM mode, NOT Bun
- `npm run dev:all` = Vite (:5173) + Hono (:3001) run concurrently
- Server port is `3001` (set via PORT env var, not the default 3000)
- `@esbuild/linux-x64` needs to be installed to run `npm run lint` — Boss must run: `npm install @esbuild/linux-x64 --save-dev`
- **Pre-existing issue:** `tsc --noEmit` times out on WSL due to Postgres/Drizzle import chain in `server/db/index.ts`. This is NOT caused by our code changes.

---

## 3. THE BIG PICTURE — One-Man Autonomous Company

```
                          ┌──────────────────────────────────┐
                          │     FOUNDER (Boss — Dubai)       │
                          │   Reviews top decisions 5min/day │
                          │   Approves critical actions      │
                          │   Steers strategy, not execution │
                          └────────────┬─────────────────────┘
                                       │
                        5 min/day review
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         BUSINESS OS                                 │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                    DASHBOARD (React :5173)                    │   │
│  │  14 widgets: Revenue, AI Spend, Security, Approvals,         │   │
│  │  Anomalies, Top Decisions, Costs, Growth, Model Quality,     │   │
│  │  Customers, Marketing ROI, System Health, Incidents, Agents  │   │
│  │  Keyboard shortcuts, mobile layout, error boundaries         │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                           │                                         │
│                           ▼                                         │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │             30+ AI AGENTS (organized by department)          │   │
│  │                                                              │   │
│  │  👑 EXECUTIVE        🛠️ ENGINEERING      📢 MARKETING      │   │
│  │  ├ Founder Orch.     ├ Bug Fixer         ├ Content Writer   │   │
│  │  ├ Head of Eng       ├ Feature Builder   ├ SEO Agent        │   │
│  │  ├ Head of Mktg      ├ Code Reviewer     ├ Ad Manager       │   │
│  │  ├ Head of Sales     ├ Testing Agent     ├ Email Mktg       │   │
│  │  └ Head of Ops       ├ Deployment Agent  └ Social Media     │   │
│  │                      └ Infrastructure                       │   │
│  │  🤝 SUPPORT/ SALES    💰 FINANCE          ⚙️ INTERNAL       │   │
│  │  ├ Customer Support  ├ Revenue Tracker   ├ SOP Engine       │   │
│  │  ├ Sales Agent       ├ Cost Tracker      ├ Governance       │   │
│  │  ├ Success Agent     ├ Budget Agent      ├ Priority System  │   │
│  │  └ Feedback Analyzer └ Invoice Agent     ├ Event System     │   │
│  │                                         └ Backup Agent     │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                           │                                         │
│        ╔══════════════════╧══════════════════════╗                   │
│        ║  CONNECTED TO YOUR SAAS PRODUCT VIA API ║                   │
│        ╚══════════════════╤══════════════════════╝                   │
└───────────────────────────┼─────────────────────────────────────────┘
                            │
                            ▼
              ┌─────────────────────────┐
              │   YOUR SAAS PRODUCT     │
              │   (any app with users)  │
              │                         │
              │  Revenue from customers │
              │  Customer feedback      │
              │  Bug reports + logs     │
              │  Usage analytics        │
              │  Marketing channels     │
              └─────────────────────────┘
```

---

## 4. HOW AGENTS WORK TOGETHER — Example Workflow

### Real Scenario: A customer reports a bug

```
Customer writes: "Export feature crashes on large files" ──┐
                                                            │
                                                            ▼
🤝 Support Agent reads ticket
  → Identifies: bug, severity HIGH, paying customer "Acme Corp" ($299/mo)
  → Creates incident → tags #bug #export #priority
  → Passes to Engineering
                                                            │
                                                            ▼
🛠️ Engineering Agent picks up incident
  → Reads error logs from your SaaS app (connected via API)
  → Analyzes code → writes fix → creates PR → runs tests
                                                            │
                                                            ▼
📋 SOP Engine checks: "Revenue-impacting fix → needs founder approval"
                                                            │
                                                            ▼
📊 Dashboard → Top Decisions: "🔴 Acme Corp export crash. Fix ready. Approve?"
                                                            │
                                                            ▼
👑 FOUNDER (Boss) presses [Yes] — 2 seconds
                                                            │
                                                            ▼
🚀 Deployment Agent deploys fix → monitors → confirms
                                                            │
                                                            ▼
🤝 Support Agent responds to customer: "Fixed! Sorry for the issue."
                                                            │
                                                            ▼
💰 Revenue Agent checks: "No churn signal from Acme Corp. All good."
📊 Feedback Analyzer: "3 other users reported export issues → now resolved"
📈 Dashboard updates: Incident resolved, customer satisfaction maintained
```

**Total founder time spent: ~2 seconds pressing [Yes].**
**Total time from bug report to fix deployed: minutes (not days).**

### Autonomy Levels (what agents can do without asking)

| Level | Meaning | Example |
|---|---|---|
| **1 — Observe** | Can read data, must ask before acting | New feature request: agent researches but asks founder to approve building |
| **2 — Act** | Can act within budget, escalates high-risk | Bug fix under $50: agent fixes and deploys. Bug affecting all users: asks founder |
| **3 — Autonomous** | Full autonomy, reports after action | Customer support reply: agent writes and sends. Deployment: agent deploys and monitors |

---

## 5. THE 30+ AI AGENTS — Detailed

### 👑 Executive Department (Orchestrators)

| Agent | Role | Workflow |
|---|---|---|
| **Founder Orchestrator** | CEO agent. Monitors all other agents. If any agent is stuck, errors, or makes bad decisions, it steps in. Decides what to escalate to the human founder. Runs quarterly strategy reviews. | Every hour: checks health of all agents → reviews decisions queue → flags anomalies → reports to dashboard |
| **Head of Engineering** | Manages all code agents. Decides bug priority vs feature requests. Reviews code quality metrics. Assigns tasks to Bug Fixer, Feature Builder, Code Reviewer. | When a bug is reported: assesses severity → assigns to Bug Fixer → tracks fix time → reports metrics |
| **Head of Marketing** | Manages campaigns, SEO, content calendar. Decides marketing budget allocation across channels. Reviews ROAS weekly. | Weekly: reviews ad performance → reallocates budget → tells Content Writer what to create → reports to dashboard |
| **Head of Sales** | Manages leads, pricing experiments, upsell campaigns. Tracks conversion funnel and customer acquisition cost. | Daily: reviews new leads → assigns follow-ups → monitors sales pipeline → adjusts pricing if needed |
| **Head of Operations** | Manages infrastructure costs, AI API costs, subscription billing. Keeps the business running under budget. | Daily: checks costs vs budget → alerts if over → recommends optimizations → pauses unnecessary spend |

### 🛠️ Engineering Department

| Agent | Workflow |
|---|---|
| **Bug Fixer** 🐛 | Watches bug reports → reads logs → reproduces → writes fix → creates PR → runs tests → deploys (based on autonomy level) |
| **Feature Builder** ✨ | Watches feature requests (from feedback, founder input, market analysis) → designs solution → codes → tests → submits for review |
| **Code Reviewer** 👁️ | Reviews every PR for: security vulnerabilities, performance issues, code style, test coverage → approves or sends back with comments |
| **Testing Agent** 🧪 | Writes unit tests + integration tests for all new code → runs test suite → reports failures → blocks deployment if tests fail |
| **Deployment Agent** 🚀 | Takes approved PR → deploys to production → monitors error rates for 15 min → rollback if errors spike → notifies founder |
| **Infrastructure Agent** ☁️ | Monitors server CPU/RAM/disk → scales up/down → checks SSL certs → monitors CDN → alerts on cost anomalies |
| **Security Agent** 🔒 | Scans dependencies for CVEs → checks for leaked keys → monitors login attempts → rotates keys on schedule → blocks suspicious IPs |

### 📢 Marketing Department

| Agent | Workflow |
|---|---|
| **Content Writer** ✍️ | Writes blog posts (product updates, tutorials, case studies) → creates email sequences → drafts social posts → tracks engagement |
| **SEO Agent** 🔍 | Monitors keyword rankings → audits site for SEO issues → suggests content improvements → tracks backlinks → reports traffic trends |
| **Ad Manager** 📺 | Runs Facebook/Google/LinkedIn ads → sets budget → A/B tests creatives → optimizes bids → tracks ROAS → pauses underperforming |
| **Email Marketing Agent** 📧 | Sends onboarding sequences → drip campaigns → re-engagement emails → newsletter → tracks open rates → A/B tests subject lines |
| **Social Media Agent** 📱 | Posts product updates → engages with followers → monitors brand mentions → replies to comments → tracks follower growth |

### 🤝 Sales & Support Department

| Agent | Workflow |
|---|---|
| **Customer Support Agent** 🎧 | Reads every support ticket → auto-replies to common questions → escalates bugs with full context → follows up after resolution → measures CSAT |
| **Sales Agent** 💼 | Follows up with trial users → sends quotes → handles onboarding calls (AI voicemail or script) → tracks deal stage → alerts on stalled deals |
| **Success Agent** 🌟 | Monitors customer health score (login frequency, feature usage, ticket volume) → reaches out to at-risk customers → suggests improvements |
| **Feedback Analyzer** 📊 | Reads ALL customer feedback (tickets, emails, reviews, surveys) → categorizes → finds patterns → generates priority-ranked improvement list |

### 💰 Finance Department

| Agent | Workflow |
|---|---|
| **Revenue Tracker** 💵 | Monitors MRR, ARR, churn rate, upsells, downgrades from connected payment processor (Stripe/PayPal) → shows on dashboard → alerts on drops |
| **Cost Tracker** 💸 | Tracks AI API spend per provider, server costs, marketing spend per channel → compares to budget → flags anomalies |
| **Budget Agent** 📋 | Ensures every agent stays within its budget → pauses/resumes agents based on spend → allocates remaining monthly budget |
| **Invoice Agent** 🧾 | Generates invoices for customers (if billing is handled through Business OS) → sends payment reminders → marks overdue accounts |

### ⚙️ Internal Systems (Infrastructure)

| System | Role |
|---|---|
| **SOP Engine** 📋 | Standard Operating Procedures — written playbooks that tell every agent HOW to do its job. SOPs cover: bug fix protocol, deployment checklist, customer reply templates, marketing campaign structure, etc. Agents read SOPs before acting. |
| **Governance System** ⚖️ | Permission matrix — defines which agents can do what, with what budget, at what autonomy level. Enforces: no agent can exceed budget, no agent can deploy without tests, no agent can access keystore. |
| **Priority System** 🔢 | Decides what's urgent vs important across ALL agents. Uses: severity (critical/high/medium/low), impact ($), deadline, customer tier, frequency. Top 3 decisions shown to founder every day. |
| **Event System** 📡 | Internal message bus. Every agent publishes events ("bug fixed", "customer replied", "deployment complete"). Other agents subscribe to relevant events. Decoupled architecture — agents don't call each other directly. |
| **Backup & DR** 💾 | Daily encrypted backups of entire `~/.business-os/` → offsite storage. Automatic recovery on corruption. Integrity verification via hash. |

---

## 6. HOW YOUR SAAS PRODUCT CONNECTS

```
Your SaaS App (ANY app — AI writing tool, CRM, task manager, analytics, etc.)
       │
       │  Connection Method 1: API Integration 🤝
       │  Your app exposes a dashboard API → Business OS reads:
       │    • Revenue (MRR, ARR, transactions)
       │    • Customer count, churn, signups
       │    • Feedback tickets, ratings
       │    • Error logs, uptime
       │
       │  Connection Method 2: Webhook Receiver 🔌
       │  Your payment processor (Stripe, PayPal) sends events:
       │    • New subscription → +$29 MRR
       │    • Cancellation → -$29 MRR, churn +1
       │    • Upgrade → +$20 MRR
       │
       │  Connection Method 3: Manual Entry ✏️
       │  Founder types numbers in Settings:
       │    • "MRR: $4,500"
       │    • "Customers: 127"
       │    • No API needed — for testing or non-connected apps
       │
       ▼
  ┌─────────────────────────────────────────────┐
  │        BUSINESS OS PROCESSES THE DATA        │
  │                                             │
  │  Revenue Agent: "MRR = $14,500 ▲ 12% MoM"   │
  │  Customer Agent: "508 customers, 4 churned"  │
  │  Feedback Agent: "12 new tickets, 3 bugs"    │
  │  Marketing Agent: "ROAS = 3.2x, spend $1.2K"│
  │                                             │
  │  → Agents take action based on the data      │
  │  → Dashboard shows live updated numbers      │
  │  → Founder reviews top decisions             │
  └─────────────────────────────────────────────┘
```

---

## 7. DATA FLOW & ARCHITECTURE

```
                    FRONTEND LAYER (:5173)
┌──────────────────────────────────────────────────────────────┐
│  React 19 + Vite 6 + Tailwind 4 + shadcn/ui                  │
│                                                              │
│  Pages: Dashboard, Mission Control, All Agents, Settings,    │
│  Security Center, FinOps, Kill Switches, SOP Viewer,         │
│  Approval Queue, Event Feed, Error Logs, etc.               │
│                                                              │
│  Dashboard: 14 widgets, 30s polling, keyboard shortcuts,     │
│  error boundaries, mobile responsive, skeleton loading       │
└──────────────────────────┬───────────────────────────────────┘
                           │
                    fetch() with X-Founder-Key
                           │
                           ▼
                     BACKEND LAYER (:3001)
┌──────────────────────────────────────────────────────────────┐
│  Hono 4 — HTTP framework with middleware                     │
│                                                              │
│  Middleware Chain (applied to all /api/* routes):            │
│  1. CORS                                                    │
│  2. Fortress (founderOnly — verifies X-Founder-Key)         │
│     → If FOUNDER_MASTER_KEY not set: allow all (disabled)   │
│     → If key set: verify HMAC, rate limit (30/min), IP check│
│                                                              │
│  Route Groups:                                               │
│  /api/agents        — Agent CRUD, pause, kill, update       │
│  /api/approvals     — Approval queue (approve/reject)       │
│  /api/logs          — Audit logs                            │
│  /api/analytics     — Health, costs, revenue, benchmarks    │
│  /api/config        — Settings hub (keys, defaults, backup) │
│  /api/sops          — SOP CRUD, execution, scheduling       │
│  /api/governance    — Permission matrix, budgets, audit     │
│  /api/priority      — Priority resolution, overrides        │
│  /api/events        — Event bus (publish, subscribe, DLQ)   │
│  /api/dashboard     — Summary + history (Phase 8.1)         │
│  /api/dashboard/data     — Manual data CRUD (Phase 8.3)    │
│  /api/dashboard/webhook  — Stripe/PayPal (Phase 8.3)       │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
                   STORAGE LAYER (~/.business-os/)
┌──────────────────────────────────────────────────────────────┐
│  ┌─ config/     — settings.json, defaults.json              │
│  ├─ data/       — dashboard-snapshots.jsonl, manual-data.json│
│  ├─ keys/       — encrypted API key vault (AES-256-GCM)     │
│  ├─ vectors/    — embedding storage (future)                │
│  ├─ logs/       — runtime logs                              │
│  └─ backups/    — daily encrypted snapshots                 │
│                                                              │
│  Fallback: Supabase Postgres (only when SUPABASE_URL set)    │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. THE 68 SYSTEMS ROADMAP

All 68 systems across 11 phases. Current progress: **System 8 (Phase 8.3)** — Founder Control Dashboard.

### PHASE 1 — Foundation (Systems 1-8)
| # | System | Status | Key Files |
|---|---|---|---|
| 1 | **Data Sovereignty & Local-First AI** | ✅ DONE | `server/config.ts`, `~/.business-os/` |
| 2 | **Unified Settings Hub** | ✅ DONE | `routes/config.ts`, `components/Settings.tsx` |
| 3 | **Backup & Disaster Recovery** | ✅ DONE | `server/backup/` |
| 4 | **SOP Engine** | ✅ DONE | `server/sop/` |
| 5 | **AI Governance & Permission System** | ✅ DONE | `server/governance/` |
| 6 | **Decision Priority System** | ✅ DONE | `server/priority/` |
| 7 | **Universal Event System** | ✅ DONE | `server/events/` |
| 8 | **Founder Control Dashboard** | 🏗️ Phases 8.1 ✅ 8.2 ✅ 8.3 ⬜ 8.4 ⬜ |

### PHASE 2 — Intelligence (Systems 9-18)
| # | System | Status |
|---|---|---|
| 9 | **Billing & Subscription Engine** | ⬜ |
| 10 | **Human Approval Workflow** | ⬜ |
| 11 | **AI Policy Engine** | ⬜ |
| 12 | **Sprint & Release Pipeline** | ⬜ |
| 13 | **Customer Health Engine** | ⬜ |
| 14 | **Marketing Automation** | ⬜ |
| 15 | **Competitive Intelligence** | ⬜ |
| 16 | **Churn Prediction** | ⬜ |
| 17 | **Revenue Forecasting** | ⬜ |
| 18 | **Cost Intelligence Engine** | ⬜ |

### PHASE 3 — Multi-Agent Orchestration (Systems 19-28)
- Agent discovery, routing, team-forming, conflict resolution, context sharing, etc.

### PHASE 4 — Memory & Learning (Systems 29-37)
- Vector store, embeddings, cross-session memory, pattern recognition

### PHASE 5 — Growth Engine (Systems 38-46)
- A/B testing, pricing optimization, viral loops, referral systems

### PHASE 6 — Financial Core (Systems 47-53)
- Full accounting, invoicing, tax compliance, multi-currency

### PHASE 7 — Security & Compliance (Systems 54-58)
- SOC2 readiness, GDPR, penetration testing, audit trails

### PHASE 8 — Developer Experience (Systems 59-62)
- CLI tools, API playground, webhook tester, debug console

### PHASE 9 — Deployment & Scaling (Systems 63-66)
- Edge deployment, horizontal scaling, CDN, cache layer

### PHASE 10 — AI Evolution (Systems 67-68)
- Model routing, fine-tuning, cost-optimized inference

**Full detailed list:** `MISSING_FEATURES_TODO.md`

---

## 9. BUILD COMPLETED SO FAR

### Phase 8.1 — Backend Aggregation Engine ✅
| File | Purpose |
|---|---|
| `server/dashboard/types.ts` | Zod schemas for all 14 dashboard sections |
| `server/dashboard/sources.ts` | 8 data source types (manual/webhook/calculated/budget/estimated/billed/internal/unknown) |
| `server/dashboard/snapshots.ts` | JSONL snapshot persistence with 10K line rotation + disk space check |
| `server/dashboard/anomalies.ts` | 10 anomaly detection rules (spend spike, revenue drop, budget overrun, brute force, hallucination, accuracy drop, stale approvals, degraded agents, latency spike) |
| `server/dashboard/decisions.ts` | Top 3 decisions generator sorted by risk × impact × deadline |
| `server/dashboard/aggregator.ts` | Main orchestrator — reads all 7 systems atomically with Promise.allSettled |
| `server/routes/dashboard.ts` | GET /api/dashboard/summary + GET /api/dashboard/history |

### Phase 8.2 — Frontend Dashboard UI ✅
| File | Purpose |
|---|---|
| `src/components/Dashboard/WidgetErrorBoundary.tsx` | Error boundary per widget — one crash ≠ white screen |
| `src/components/Dashboard/useDashboard.ts` | 30s polling hook with visibility change + online events |
| `src/components/Dashboard/DashboardSkeleton.tsx` | Loading shimmer matching widget layout |
| `src/components/Dashboard/registry.ts` | Central widget registry (14 widgets) |
| `src/components/Dashboard/widgets/RevenueWidget.tsx` | MRR, ARR, MoM growth, sparkline, source badge |
| `src/components/Dashboard/widgets/AISpendWidget.tsx` | Total spend, by provider, budget bars per agent |
| `src/components/Dashboard/widgets/SecurityWidget.tsx` | Alerts, key status grid, failed logins, prompt injections |
| `src/components/Dashboard/widgets/ApprovalsWidget.tsx` | Pending count, high risk count, oldest hours, total impact |
| `src/components/Dashboard/widgets/AnomaliesWidget.tsx` | All anomalies with severity badges (critical/warning/info) |
| `src/components/Dashboard/widgets/TopDecisionsWidget.tsx` | Priority-ordered decisions with risk colors, urgency dots, deadlines |
| `src/components/Dashboard/widgets/CostsWidget.tsx` | Total costs, breakdown by category |
| `src/components/Dashboard/widgets/GrowthWidget.tsx` | Signups, activation rate, retention, LTV, CAC |
| `src/components/Dashboard/widgets/ModelQualityWidget.tsx` | Accuracy, hallucination rate, latency, cost/1K |
| `src/components/Dashboard/widgets/CustomersWidget.tsx` | CSAT, NPS, tickets, response time |
| `src/components/Dashboard/widgets/MarketingWidget.tsx` | Spend, ROAS, CAC, by-channel breakdown |
| `src/components/Dashboard/widgets/HealthWidget.tsx` | Uptime %, error rate, P95 latency, queue depth |
| `src/components/Dashboard/widgets/IncidentsWidget.tsx` | Open/resolving/resolved incidents, critical count |
| `src/components/Dashboard/widgets/AgentsWidget.tsx` | Active/paused/killed/error/offline, agent list |
| `src/components/Dashboard/FounderDashboard.tsx` | Main page — grid layout, keyboard shortcuts (G D, R, ,, ., Enter, Esc, ?), help modal, error/loading/empty states, mobile-responsive |

### Bug Fixes Applied
| Issue | Fix |
|---|---|
| Server crash on startup (`require()` in ESM) | Changed `require('./store')` → ES import in `server/sop/engine.ts` |
| Fortress middleware blocking all requests when `FOUNDER_MASTER_KEY` unset | Changed from return 500 → `await next()` pass-through |
| Zod `parse()` throwing opaque errors | Changed to `safeParse()` with detailed error path logging |
| NaN crashing validation | Added `\|\| 0` fallback in `computeApprovalData` costImpact |
| Missing CSS variables for widget backgrounds | Added `--color-surface` + `--color-surface-secondary` to `index.css` |

---

## 10. CRITICAL DESIGN DECISIONS

### Why local-first?
- AI providers are stateless — they never see business data, only isolated API calls
- No cloud vendor lock-in. Entire business runs from one folder (`~/.business-os/`)
- Privacy: sensitive data (customer revenue, strategy) never leaves your machine
- One founder, one laptop — no need for cloud scaling

### Why 30+ agents instead of one big agent?
- **Fault isolation** — one agent crashing doesn't stop the business
- **Specialization** — each agent has focused tools and knowledge
- **Autonomy levels** — critical agents (deployment, finance) have lower autonomy, support agents have higher
- **Observability** — you can see exactly which agent did what, when

### Why approval gates?
- Founder knows the strategy. Agents execute tactics.
- Every critical action (deploy, spend money, change pricing) requires approval
- Non-critical actions (reply to ticket, write blog post, run tests) are autonomous

### Why no `npm install` without approval?
- Boss runs Windows/WSL — package installs must be done in the correct terminal
- Some packages need native compilation (like `@esbuild/linux-x64`) which only works in WSL
- prevents accidental `npm install` in wrong directory

---

## 11. FILES MAP

### Server Core (Hono backend :3001)
| File | What it does |
|---|---|
| `server/index.ts` | Entry point. Initializes data dir, keystore, mounts ALL routes, starts backup/SOP schedulers, runs dashboard startup smoke test |
| `server/env.ts` | Environment variable validation with Zod |
| `server/config.ts` | Data directory management (`~/.business-os/`), settings read/write, backup config |
| `server/store.ts` | In-memory data store (agents, approvals, logs) with Supabase fallback |
| `server/keystore.ts` | AES-256-GCM encrypted API key vault |
| `server/types.ts` | Backend types (Agent, Approval, Log, etc.) |
| `server/middleware/fortress.ts` | Founder authentication — X-Founder-Key HMAC verification, rate limiting, IP allowlist |

### Dashboard System (`server/dashboard/`)
| File | Lines | What it does |
|---|---|---|
| `types.ts` | 223 | Zod schemas for all 14 dashboard sections + anomaly + decision types |
| `sources.ts` | 60 | 8 data source attribution functions |
| `snapshots.ts` | 117 | JSONL persistence, 10K rotation, disk space check, gzip archiving |
| `anomalies.ts` | 252 | 10 anomaly detection rules |
| `decisions.ts` | 173 | Top 3 decisions sorted by risk × impact × deadline |
| `aggregator.ts` | 332 | Main orchestrator — reads 7 systems, computes 14 sections, detects anomalies, generates decisions, validates with safeParse |

### Dashboard Routes
| File | Endpoints |
|---|---|
| `server/routes/dashboard.ts` | `GET /summary` — full dashboard, `GET /history` — past snapshots |

### AI Layer (`server/ai/`)
| File | What it does |
|---|---|
| `provider.ts` | Abstract AI provider interface |
| `anthropic.ts` | Claude adapter (Opus/Sonnet/Haiku) |
| `openai.ts` | GPT adapter (GPT-4o, o3) |
| `gemini.ts` | Gemini adapter (2.5 Pro, 2.0 Flash) |
| `router.ts` | Provider router — switches by Settings |
| `context.ts` | Business context packer — injects company data into AI requests |

### Other Server Modules
| Path | What it does |
|---|---|
| `server/sop/` | SOP Engine — CRUD, execution, scheduling, orphan recovery |
| `server/governance/` | Permission matrix, budgets, enforcement, audit trail |
| `server/priority/` | Priority resolution, overrides, escalation |
| `server/events/` | Event bus — publish, subscribe, DLQ, replay, replay |
| `server/backup/` | Backup scheduler, offsite upload, integrity verification |
| `server/routes/agents.ts` | Agent CRUD + pause/kill/update |
| `server/routes/approvals.ts` | Approval queue (approve/reject) |
| `server/routes/logs.ts` | Audit log viewer |
| `server/routes/analytics.ts` | Health, costs, revenue, benchmarks |
| `server/routes/config.ts` | Settings hub (~40 endpoints) |
| `server/routes/sops.ts` | SOP CRUD + execution + scheduling |
| `server/routes/governance.ts` | Matrix, budgets, audit, enforce |
| `server/routes/priority.ts` | Resolve, override, undo, stats |
| `server/routes/events.ts` | Publish, subscribe, DLQ, stats |

### Frontend (`src/`)
| File | What it does |
|---|---|
| `App.tsx` | Main app — view routing, data loading, notification panel, modals |
| `main.tsx` | Entry point |
| `api/client.ts` | API client with auth headers — all endpoints |
| `components/Dashboard/` | Founder Dashboard — 18 files, 14 widgets, keyboard shortcuts |
| `components/Settings.tsx` | Command center — API keys, defaults, backup, business info |
| `components/MissionControl.tsx` | Original main dashboard |
| `components/KillSwitches.tsx` | Emergency shutdown — global pause/kill/revive |
| `components/SecurityCenter.tsx` | Security monitoring |
| `components/FinOpsOverview.tsx` | Budget & cost management |
| `components/Sidebar.tsx` | Navigation sidebar with 5 sections |

---

## 12. KNOWN ISSUES

| Issue | Cause | Workaround |
|---|---|---|
| WSL tsx timeout on `server/db/index.ts` | Postgres + Drizzle + Supabase import chain hangs in tsx on WSL | Don't run `npm run lint`. Individual file compilation works. |
| `npm run lint` fails | `@esbuild/linux-x64` not installed | Run `npm install @esbuild/linux-x64 --save-dev` in WSL |
| 19 TS errors in routes (agents, analytics, approvals, logs) | Multi-tenant org params added to routes but not implemented in store functions | Pre-existing — not caused by phase 8 work |
| Server port is 3001, not 3000 | PORT env var set in `vite.config.ts` proxy target | Vite proxy already points to 3001 in config |

---

## 13. QUICK REFERENCE

### Commands
| Command | What it does |
|---|---|
| `npm run dev:all` | Start frontend (:5173) + backend (:3001) together |
| `npm run dev` | Frontend only |
| `npm run server` | Backend only |
| `npm run build` | Production build |
| `npm run lint` | TypeScript check (needs `@esbuild/linux-x64`) |

### Data Locations
| Path | What |
|---|---|
| `~/.business-os/` | Root data directory |
| `~/.business-os/config/settings.json` | Business settings |
| `~/.business-os/keys/` | Encrypted API keys |
| `~/.business-os/data/dashboard-snapshots.jsonl` | Dashboard history snapshots |
| `~/.business-os/data/manual-dashboard-data.json` | Manually entered business numbers |
| `~/.business-os/backups/` | Daily encrypted backups |

### Ports
| Service | Port |
|---|---|
| Vite (frontend) | 5173 |
| Hono (backend) | 3001 |

### Production Mandate (FINAL RULE)
Every system, every feature, every line of code must pass:
- All 16 worst-case scenarios (error, loading, empty, stale, offline, malicious input, concurrency, timeout, rate limit, auth failure, data corruption, disk full, API outage, memory pressure, race condition, dependency failure)
- Production-ready (no TODOs, no shortcuts, no "fix later")
- Real-world (works with real Stripe, real customers, real data)
- Real-time (30s polling or better, instant refresh on data change)
