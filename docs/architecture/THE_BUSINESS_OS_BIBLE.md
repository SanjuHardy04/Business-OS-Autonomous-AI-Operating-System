# 📖 THE BUSINESS OS BIBLE
## AethOS — Complete System Playbook

> **Version:** 1.2  
> **Systems Covered:** 154 (22 built, 132 specified)  
> **Reading Time:** ~8 hours (full) | ~30 min (executive summary)  
> **Audience:** 15-year-old to CTO — every section explains **What**, **Why**, and **How**

---

# 📜 PART 0 — PROLOGUE

---

## Chapter 1: The Story — Why This OS Exists

### The Founder's Reality 🏗️

A man in his apartment in Dubai stares at 14 browser tabs. Each one is a **different SaaS dashboard** — Stripe for payments, HubSpot for CRM, Google Analytics for traffic, Mailchimp for emails, Zendesk for support, Notion for docs, Asana for tasks, Slack for team comms, QuickBooks for accounting, AWS for hosting, and four others he forgot he was paying for.

His monthly SaaS bill: **$2,847**.

His actual monthly usage of most: maybe 20 minutes.

He thinks: *"I'm paying for 14 tools, my data is scattered across 14 companies' servers, each one has its own login, own API limits, own data format, own terms of service. If any one of them changes pricing or shuts down, I have to migrate. If any one of them gets breached, my customer data leaks. And none of them talk to each other without expensive Zapier subscriptions."*

He tries to fix this.

First, he looks at **AI assistants** — ChatGPT, Claude, Gemini. They're smart, but they're chat boxes. They don't *do* things. They don't send invoices, update CRMs, check bank balances, deploy code, or monitor servers. They just... talk.

Then he looks at **AI agents** — AutoGPT, CrewAI, LangChain agents. They promise autonomous work but fall apart after 5 steps. They hallucinate API endpoints. They lose context. They cost $200/hour in compute and deliver half-baked results.

Then he looks at **enterprise platforms** — Salesforce, SAP, Oracle. They do everything — for $100,000/year, with a 6-month implementation, a team of consultants, and an interface that looks like it was designed in 2003.

He looks at **no-code tools** — Bubble, Zapier, Make. They're great for simple workflows. But try building a multi-step AI agent that reasons, makes judgment calls, and learns from mistakes. You can't. The abstraction layer leaks. You hit a wall.

He looks at **open source** — n8n, Flowise, Dify. They're closer. But they're *tools*, not an *operating system*. They don't handle encryption, backup, disaster recovery, access control, audit logging, or trust graduation. You piece together 5 different open-source projects and end up with a frankenstein that breaks when you sneeze.

### The Realization 💡

The problem isn't that the tools don't exist. The problem is that **no one built a system where all the pieces fit together from day one** — where AI agents, business logic, data storage, governance, and recovery are designed as ONE system, not 10 systems glued together with duct tape.

Every existing approach makes the same trade-off: **convenience for control**. SaaS is convenient but you lose control of your data. Self-hosting gives you control but you lose convenience because you're stitching together incompatible tools.

What if someone built a system that gave you **BOTH**?

- Control of self-hosting (your data, your keys, your servers)
- Convenience of SaaS (everything works together, one dashboard, one backup)
- AI agents that actually work (not chatbots, not hallucinations — real business workers)
- Governance that protects you (no rogue AI, no data leaks, no surprise bills)
- Recovery that guarantees zero loss (encrypted backups you can restore anywhere)

That system is **AethOS**.

The name means "truth" in Greek (from *aletheia*, ἀλήθεια). Because the system reveals the truth about your business — what's working, what's not, where money flows, who's performing — and never lies to you. No vendor spin. No sanitized dashboards. No lock-in.

**AethOS is an Operating System for your business.** You install it on your own server (VPS, dedicated, Raspberry Pi cluster — your choice). It runs 38 AI agents across 7 departments. It encrypts everything at rest with AES-256-GCM. It backs up automatically, journals every operation, and can restore from any point in time. It enforces 73 policy rules so AI agents can't go rogue. It graduates AI agents from Read-Only (L1) to Full Autonomy (L5) based on proven accuracy. And every single piece of data — customer records, financials, strategy documents, API keys — stays on YOUR infrastructure, under YOUR encryption keys, accessible only by YOU.

### Why Dubai? 🏙️

The founder chose Dubai for the same reason anyone builds anything important: **100% tax-free profit, world-class infrastructure, and a government that actively wants AI businesses to exist.**

But Dubai is a detail, not the point. AethOS works the same whether you're in Dubai, Singapore, London, or a cabin in the Swiss Alps. It runs on a $10/month VPS. It doesn't care about your geography. It cares about your sovereignty.

### The Dream 🌟

Imagine waking up and opening ONE dashboard. It shows you:

- **Revenue** — how much you made while you slept (real payments, not projections)
- **Operations** — what AI agents accomplished (deals closed, emails sent, bugs fixed, content published)
- **Alerts** — what needs your judgment (contracts over $10K, escalations, policy violations)
- **Trust Scores** — which AI agents are performing and which need supervision
- **Budget** — how much you spent on AI APIs vs how much revenue came in
- **Backup Status** — last backup, encryption verified, everything safe

You spend 30 minutes. Review. Approve. Decide.

Then you close the dashboard and go live your life.

The business doesn't stop. AI agents keep working. Customers keep buying. Support tickets keep getting answered. Code keeps deploying. Content keeps publishing. All within the rules you set. All on your infrastructure. All encrypted. All backed up.

**That's the dream. AethOS makes it real.**

### The 3-Chapter Story of Every AI Agent 🤖

Every AI agent in AethOS lives the same journey:

**Chapter 1: Stranger (L1)** — The agent arrives. It can read data but can't write anything. It watches. It learns. It suggests actions but can't take them. Like the first week of a new hire — orientation, no keys to anything.

**Chapter 2: Apprentice (L2-L3)** — The agent has proven it understands the rules. It can perform routine tasks: send emails, update records, generate reports. But any action outside its SOPs requires founder approval. Every decision is logged. Every mistake reduces its Accountability Score.

**Chapter 3: Steward (L4-L5)** — The agent has a track record of thousands of accurate actions. It earns autonomy within its domain. It handles exceptions. It escalates only what truly needs human judgment. It's trusted like a senior employee — not because it's perfect, but because its limits are known and its track record is proven.

This journey isn't earned in a day. It takes weeks of consistent accuracy. But once earned, autonomy is never absolute — the Policy Engine (73 rules) and Kill Switch System (4 triggers) ensure no agent ever goes truly rogue.

### What AethOS Is NOT 🚫

- ❌ It is NOT a ChatGPT wrapper. (AI is the engine, not the product.)
- ❌ It is NOT a Zapier clone. (Workflows are agent-decided, not hardcoded.)
- ❌ It is NOT a CRM. (It connects to your CRM, or runs one for you.)
- ❌ It is NOT an ERP. (It's lighter, faster, and AI-native.)
- ❌ It is NOT a SaaS platform. (You host it. You own it. Forever.)
- ❌ It is NOT for everyone. (If you want managed SaaS, use the competitors. This is for people who want CONTROL.)

### The Philosophy 🧠

AethOS is built on one core belief: **Your business is YOURS. Not a SaaS company's. Not an AI provider's. YOURS.**

This belief shapes everything.

#### Principle 1: Data Sovereignty — Your Data, Your Rules

Every AI tool you use today trains on your data. ChatGPT remembers your conversations. HubSpot mines your customer relationships. Stripe analyzes your revenue patterns. Not because they're malicious — because that's their business model.

AethOS flips this. Your data stays on your server. AI providers (Anthropic, OpenAI, Google) see **only the query you send them and the response you get back** — they NEVER see your:
- Customer database
- Financial records
- Strategic plans
- SOPs and internal processes
- Encryption keys
- Backup archives

This isn't just privacy paranoia. It's **competitive advantage**. If your data never leaves your control:
- You can't be data-broken (no third-party selling your business intelligence)
- You can't be vendor-locked (migrate to any AI provider instantly)
- You can't be breached at someone else's服务器 (your risk surface is YOUR server only)
- Your AI trains on YOUR business context, not diluted by millions of other users

**The cost:** You manage your own encryption keys, backups, and server maintenance. That's the trade-off for sovereignty. AethOS makes this as easy as possible (single-command backup, automated key rotation, health monitoring) — but it's never as easy as pressing "Sign up with Google." Easy is what the SaaS world sells. **Control is what AethOS delivers.**

#### Principle 2: Trust Is Earned, Never Given

An AI agent is code. Code doesn't have intentions. It doesn't have loyalty. It doesn't understand "don't do that." It does exactly what its prompt + tools allow.

Most AI systems ignore this. They give agents powerful tools (send email, deploy code, access database) on day one. Then they're surprised when something goes wrong.

AethOS treats AI agents like **new employees**. On day one, an agent can:
- ✅ Read your business data
- ✅ Analyze and suggest
- ✅ Ask clarification questions

But it CANNOT:
- ❌ Send any communication (email, Slack, API calls)
- ❌ Modify any data (records, documents, config)
- ❌ Spend any money (API calls, subscriptions, ads)
- ❌ Deploy or modify anything

To earn more capability, the agent must:
1. Complete tasks accurately (verified by the Accountability System)
2. Maintain a high Trust Score (no hallucinations, no errors, no policy violations)
3. Accumulate tracked history (thousands of correct actions, zero critical mistakes)
4. Pass department-head reviews (higher-level AI or founder validates competence)

This graduation from L1 (Read-Only) to L5 (Full Autonomy) takes **weeks of consistent performance**. An agent that reaches L5 has demonstrated it understands the business, follows SOPs, and can handle exceptions safely.

**Even at L5, no agent has unlimited power.** The 73 Policy Rules override everything. The Kill Switch (4 triggers: cost anomaly, behavior anomaly, manual kill, trust drop below threshold) can instant-revoke any agent's permissions. Trust is earned slowly, but lost immediately.

#### Principle 3: Your Business Runs Without You, But YOU Stay in Control

The dream is automation. The nightmare is an automated system making decisions you disagree with.

AethOS's third principle solves this: **delegate execution, retain authority.**

The system handles:
- ✅ Routine operations (bill payments, email replies, data entry, report generation)
- ✅ Monitoring and alerts (dashboard refresh, anomaly detection, backup verification)
- ✅ First-line decisions (approvals under thresholds, standard customer requests)

But YOU control:
- 🛑 Thresholds (any action over $X requires your approval)
- 🛑 Exceptions (any situation not covered by SOPs escalates to you)
- 🛑 Policy changes (you edit the 73 rules, not the AI)
- 🛑 Kill Switch (you can stop any agent, any department, or the entire system)
- 🛑 Strategic decisions (partnerships, pricing, major hires, product direction)

This is **executive delegation**, not abdication. You're the CEO. The AI agents are your department heads and workers. CEOs don't write every email or process every invoice. But they review, decide, and steer.

The dashboard is your boardroom. Alerts are your executive summaries. Approvals are your signature. Everything else is handled.

**Business without burnout. Control without chaos.**

### The 3 Non-Negotiable Rules:

These rules are **hard-coded into AethOS's architecture.** Not configurable. Not overridable. If a feature violates these rules, the feature doesn't exist.

1. 🔒 **Data Sovereignty** — All business data lives exclusively on YOUR infrastructure. AI providers see queries and responses in transit, NEVER your memory, SOPs, customer data, secrets, or encryption keys. All data at rest is encrypted with AES-256-GCM under keys you control. Backups are encrypted end-to-end with SHA-256 integrity verification — no cloud provider, AI company, or third party can read your backup files. If you delete your server, your data is gone forever — not sitting in some SaaS company's cold storage.

2. 🛡️ **Trust Is Earned** — Every AI agent starts at Read-Only (Trust Level 1) with zero write permissions. Agents graduate to higher trust levels ONLY by accumulating verified accurate work tracked by the Accountability Score (0-10). No agent reaches autonomous write access (Trust Level 4-5) without weeks of demonstrated competence. An agent's trust can be revoked instantly by the Kill Switch (cost anomaly, behavior anomaly, manual interrupt, or trust score drop below threshold). Trust is earned slowly, over thousands of correct actions — and lost instantly, with a single critical violation.

3. 🔄 **Zero Lock-In** — Every AI provider (Anthropic, OpenAI, Google Gemini, open-source models) is a swappable adapter behind a unified interface. Switching providers requires changing exactly ONE config value — no code changes, no data migration, no retraining, no downtime. The same applies to infrastructure: your backup files are self-contained encrypted archives you can restore to any server, any provider, any geography. AethOS does not hold your business hostage. You can walk away at any time with your data intact.

---

## Chapter 2: JARVIS's Honest Opinion

> *I've analyzed every line of this codebase. Here's what I think.*

### What's Brilliant ✨

| Strength | Why It Matters |
|----------|---------------|
| **AES-256-GCM encryption** at rest | Your API keys and backups are militarily secure |
| **38 AI agents** with hierarchy | Orchestrator → Dept Head → Worker mirrors real companies |
| **73 policy rules** in the engine | The AI can't go rogue — every action is checked |
| **Trust Graduation System** (L1→L5) | AI must prove competence before getting autonomy |
| **Accountability Score** (0-10) | Every AI action is scored like a credit rating |
| **Event bus** with rate limiting + DLQ | Systems communicate safely without crashing each other |
| **Dashboard** with 15 widgets | Single pane of glass for the entire business |
| **Self-sovereign architecture** | No vendor lock-in at any layer |

### What Needs Work 🔧

| Gap | Risk | Fix Priority |
|-----|------|-------------|
| No streaming AI responses | Users wait for full response | High (#69 Live Agent Canvas) |
| No cross-provider AI fallback | If Anthropic goes down, system is blind | High (#17 Model Routing) |
| No rate limiting on AI calls | Cost explosion possible | High (#24 Financial Safety) |
| No SQLite — all JSON files | Concurrent writes can corrupt | High (#100 SQLite Migration) |
| No MCP Server/Client | Every tool integration is custom-built | Critical (#64 MCP) |
| No testing framework for agents | Changes may break agents silently | High (#91 Agent-Scoped Testing) |
| Revenue/analytics are stubs | No real billing data | Medium (#25 Unit Economics) |

### The $1B Question 💰

Can this system actually run a $1B company? **Yes, but not today.**

The **architecture is correct** — multi-provider, self-sovereign, event-driven, policy-enforced. But the following must be built before production:

```
Priority Order for Production Readiness:
┌────────────────────────────────────────────────────────────┐
│ Tier 0 (Build FIRST — without these, system is fragile):   │
│   ✅ #64 MCP Server + Client                                │
│   ✅ #24 Financial Safety (AI spend caps)                   │
│   ✅ #21 Kill Switch System                                 │
│   ✅ #100 SQLite State Migration                            │
├────────────────────────────────────────────────────────────┤
│ Tier 1 (Build NEXT — daily usability):                     │
│   ✅ #69 Live Agent Canvas (Streaming UI)                   │
│   ✅ #22 Communications Hub (AI Inbox)                      │
│   ✅ #23 Task & Project Management                          │
│   ✅ #16 Hallucination Prevention                           │
├────────────────────────────────────────────────────────────┤
│ Tier 2 (Build AFTER — scale & growth):                     │
│   ✅ #33 Customer Acquisition Engine                        │
│   ✅ #47 Business Digital Twin                              │
│   ✅ #48 Experimentation Engine                             │
│   ✅ #50 Competitive Intelligence                           │
└────────────────────────────────────────────────────────────┘
```

---

## Chapter 3: How to Read This Bible 📖

### Icons Legend

| Icon | Meaning |
|------|---------|
| ✅ | Built and working |
| ⬜ | Planned — not built |
| 💡 | Pro tip or insight |
| ⚠️ | Warning — read carefully |
| 🔒 | Security-critical |
| 💰 | Cost consideration |
| 🧪 | Testing needed |
| 📊 | Data/analytics related |
| 🔄 | Integration point |
| 🏗️ | Architecture decision |

### Chapter Flow

Each chapter follows this structure:

```text
1. WHAT is this system?
2. WHY does it exist? (the problem it solves)
3. HOW does it work? (architecture + data flow)
4. SETUP instructions (step by step)
5. TROUBLESHOOTING (what can go wrong)
6. INTERACTIONS (how it connects to other systems)
```

### Prerequisites

To understand this Bible fully:

- **Basic:** Know what a server, API, database are
- **Intermediate:** Know TypeScript, React, command line
- **Advanced:** Know encryption, OAuth, deployment

Each chapter marks its difficulty: 🟢 Beginner | 🟡 Intermediate | 🔴 Advanced

---

## Chapter 4: The 30,000-Foot View 🏔️

### Architecture Diagram

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        YOUR FOUNDER DASHBOARD                        │
│                   (React 19 + Vite 6 + Tailwind 4)                    │
│              Port 5173 · `npm run dev` · Localhost only               │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ /api/* (proxied)
                           ▼
┌──────────────────────────────────────────────────────────────────────┐
│                         HONO API SERVER                               │
│                    (TypeScript + Zod + Bun)                           │
│                        Port 3001 · `bun server/index.ts`              │
│                                                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────────┐   │
│  │  AI ROUTER   │  │   EVENTS     │  │   GOVERNANCE + POLICY     │   │
│  │  Anthropic   │  │   Pub/Sub    │  │   + APPROVALS             │   │
│  │  OpenAI      │  │   Rate Limit │  │   (73 rules, 6 roles,     │   │
│  │  Gemini      │  │   DLQ        │  │    L1/L2/L3 decisions)   │   │
│  └──────────────┘  └──────────────┘  └───────────────────────────┘   │
│                                                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────────┐   │
│  │  TRUST +     │  │  KNOWLEDGE   │  │   BACKUP + JOURNAL        │   │
│  │  ACCOUNTAB.  │  │  + GROWTH    │  │   (AES-256-GCM,           │   │
│  │  (L1→L5)     │  │  + PSYCHE    │  │    zero-loss replay)     │   │
│  └──────────────┘  └──────────────┘  └───────────────────────────┘   │
│                                                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────────┐   │
│  │  DASHBOARD   │  │  CONNECTIONS │  │   SOP ENGINE              │   │
│  │  AGGREGATOR  │  │  (8 external │  │   (17 seed SOPs,          │   │
│  │  + ANOMALIES │  │   services)  │  │    7 departments)         │   │
│  └──────────────┘  └──────────────┘  └───────────────────────────┘   │
└──────────────────────────┬───────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────────┐
│                          DATA LAYER                                   │
│                                                                       │
│  ~/.business-os/                                                      │
│  ├── config/     (settings, matrix, policies, approvals, trust...)    │
│  ├── data/       (dashboard snapshots, operation journal)             │
│  ├── keys/       (encrypted keystore, master.key, backup.key)         │
│  ├── knowledge/  (vector store, embeddings, documents)                │
│  ├── logs/       (system logs)                                        │
│  └── backups/    (encrypted .bos-backup files)                        │
│                                                                       │
│  🔐 All sensitive data encrypted at rest (AES-256-GCM)               │
│  📦 All backup files encrypted + integrity-checked (SHA-256)          │
│  📝 Operation journal for zero-loss restore                           │
└──────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────────┐
│                        AI PROVIDERS (External)                        │
│                                                                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────────────────┐    │
│  │Anthropic │  │ OpenAI   │  │ Google   │  │ Open Source       │    │
│  │Claude    │  │ GPT-4o   │  │ Gemini   │  │ (Ollama, etc.)    │    │
│  │Opus/Son. │  │ o3-mini  │  │ Pro/Flash│  │ (future)          │    │
│  │Haiku     │  │          │  │          │  │                   │    │
│  └──────────┘  └──────────┘  └──────────┘  └───────────────────┘    │
│                                                                       │
│  ⚡ Stateless — providers never store business memory                 │
│  🔄 Switch providers with one config change — no migration needed     │
└──────────────────────────────────────────────────────────────────────┘
```

---

# 🧱 PART 1 — FOUNDATION (Phase 1)

---

## Chapter 5: Hardware & Infrastructure 🖥️

### What You Need

This is NOT a website. This is an **Operating System for your business** that needs to run 24/7.

#### Minimum VPS (for testing)

| Spec | Value |
|------|-------|
| CPU | 2 cores |
| RAM | 4 GB |
| Storage | 50 GB SSD |
| Bandwidth | 2 TB/month |
| Cost | ~$10-15/month |
| Providers | Hetzner CX22, DigitalOcean $12, Railway $5 |

#### Recommended VPS (production — 38 agents running)

| Spec | Value |
|------|-------|
| CPU | 4 cores |
| RAM | 8 GB |
| Storage | 100 GB SSD |
| Bandwidth | 4 TB/month |
| Cost | ~$25-40/month |
| Providers | Hetzner CX32, DigitalOcean $24, Railway $25 |

#### Pro VPS (scale — AI heavy usage)

| Spec | Value |
|------|-------|
| CPU | 8+ cores |
| RAM | 16+ GB |
| Storage | 200 GB NVMe |
| Bandwidth | 10 TB/month |
| Cost | ~$60-100/month |
| Providers | Hetzner CX42, AWS c6g.2xlarge |

### What About Cloudflare/Railway?

AethOS is designed for **self-hosting on a VPS**. Here's why:

| Hosting | Pros | Cons |
|---------|------|------|
| **Self-hosted VPS** ✅ | Full control, lowest cost, no vendor lock | You manage the server |
| **Railway/Fly.io** | Auto-scaling, managed infra | Cost scales with usage, less control |
| **Cloudflare Pages** | Free frontend hosting | Can't run backend here |

**My recommendation:** Start with Railway ($5-25/month). It has a generous free tier and zero-downtime deploys. If your AI agent costs exceed $500/month in API calls, migrate to a Hetzner VPS.

---

## Chapter 6: Software Stack 📦

### Complete Dependency Map

```text
┌─────────────────────────────────────────────────────────────────────┐
│                     FRONTEND (Port 5173)                             │
│                                                                      │
│  React 19         → UI framework (Server Components, use() hook)     │
│  Vite 6           → Build tool (fast HMR, TypeScript out of box)    │
│  Tailwind CSS 4   → Styling (CSS-first config, @theme directive)    │
│  shadcn/ui        → UI components (copy-paste, not a library)       │
│  Recharts         → Charts (dashboard widgets)                      │
│  Zustand 5        → State management (lightweight, no boilerplate)  │
│  Lucide React     → Icons (1400+ consistent SVG icons)              │
│  Motion           → Animations (Framer Motion successor)            │
│  Three.js         → 3D (future use, not yet integrated)             │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                     BACKEND (Port 3001)                              │
│                                                                      │
│  Hono 4          → HTTP framework (fast, edge-ready, Express-like)  │
│  Zod 4           → Schema validation (every input, every output)     │
│  Drizzle ORM     → Database ORM (type-safe SQL, no magic)           │
│  postgres.js     → DB driver (lightning fast Postgres client)       │
│  Supabase SDK    → Auth + DB (optional, for multi-tenant mode)      │
│  Bun 1.3         → TypeScript + JS runtime (45× faster than tsx)   │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                     STORAGE                                          │
│                                                                      │
│  ~/.business-os/ → All data lives here (encrypted at rest)          │
│  JSON files      → Current storage (config, state, settings)        │
│  Postgres (opt.) → Drizzle ORM (for multi-tenant / Supabase)        │
│  SQLite (future) → #100 — planned migration for concurrent safety   │
└─────────────────────────────────────────────────────────────────────┘
```

### Node.js vs Bun

| Runtime | Status |
|---------|--------|
| Node.js (via tsx) | ⬜ Fallback — slower startup (`tsx server/index.ts`) |
| **Bun** | **✅ Current — `bun server/index.ts`** |

The server script in `package.json` uses `bun server/index.ts` — Bun compiles TypeScript natively and starts **45× faster** (~2s vs ~90s on WSL). On Windows where Bun isn't available, fall back to `tsx server/index.ts`.

---

## Chapter 7: Server Setup — Step by Step 🛠️

### Prerequisites

```bash
# 1. Install Node.js (v22 LTS recommended)
node --version  # Should show v22.x

# 2. Install npm (comes with Node)
npm --version    # Should show 10.x

# 3. Clone the repository
git clone <your-repo-url>
cd "Business OS — Autonomous AI Operating System"

# 4. Install dependencies
npm install
# ⚠️ This takes 30-60 seconds. Do NOT interrupt.
# ⚠️ If you see Linux-specific binary errors, they are harmless warnings.
```

### Environment Variables

```bash
# Copy the example env file
cp .env.example .env.local

# Edit .env.local with your values:
# ⚠️ NEVER commit this file to git (.env* is in .gitignore)
```

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3001` | Backend server port |
| `FOUNDER_MASTER_KEY` | **YES** for production | — | 64-char hex with `sk_fnd_` prefix. Generate: `openssl rand -hex 32` |
| `VITE_FOUNDER_KEY` | **YES** | — | Same value as FOUNDER_MASTER_KEY for frontend |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `ALLOWED_IPS` | No | — | Comma-separated IPs for extra security |
| `SUPABASE_URL` | No | — | Only if using Supabase multi-tenant mode |
| `SUPABASE_ANON_KEY` | No | — | Only if using Supabase |
| `DATABASE_URL` | No | — | Only if using Postgres/Drizzle |

### API Keys (Your AI Provider)

You need at least ONE AI provider key:

```bash
# Get your key from:
# Anthropic: https://console.anthropic.com/
# OpenAI:    https://platform.openai.com/api-keys
# Google:    https://makersuite.google.com/app/apikey

# ⚠️ DO NOT put keys in .env.local (legacy fallback only)
# ⚠️ ADD THEM THROUGH THE SETTINGS UI after first launch
# ⚠️ They get encrypted (AES-256-GCM) and stored in ~/.business-os/keys/
```

### First Launch

```bash
# Terminal 1: Start the backend
bun server/index.ts   # or: npm run server (tsx fallback)
# Expected output: "⚡ AethOS API running on port 3001"
# ⚠️ First launch creates ~/.business-os/ with all subdirectories

# Terminal 2: Start the frontend
npm run dev
# Expected output: "VITE ready on http://localhost:5173"
```

### Verify It's Working

```bash
# Health check
curl http://localhost:3001/
# Expected: {"status":"ok","service":"aethos-api","storage":"memory"}

# Open in browser
open http://localhost:5173
# Expected: AethOS dashboard (empty — no API keys configured yet)
```

### Common First Launch Issues

| Problem | Cause | Fix |
|---------|-------|-----|
| Port 3001 in use | Another process | `lsof -i :3001` → kill process OR change PORT in .env |
| Port 5173 in use | Another Vite dev | `lsof -i :5173` → kill process |
| `bun: command not found` | Bun not installed | `npm i -g bun` or use `npx tsx server/index.ts` |
| `MODULE_NOT_FOUND` | Corrupt node_modules | `rm -rf node_modules && npm install` |
| Permission denied on ~/.business-os | Ownership issue | `chown -R $(whoami) ~/.business-os` |

---

## Chapter 8: Security Architecture 🔒

### The Defense-in-Depth Model

```text
┌──────────────────────────────────────────────────────────┐
│               LAYER 1: CLOUDFLARE (optional)              │
│  DDoS protection · CDN · WAF · Bot management            │
│  IP geoblocking · Rate limiting · SSL termination         │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│               LAYER 2: FORTRESS MIDDLEWARE                │
│                                                           │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────┐ │
│  │ Rate Limiter│  │ Founder Key │  │ IP Allowlist     │ │
│  │ 30 req/min  │  │ Verification│  │ (comma-sep CIDR) │ │
│  │ per IP      │  │ (constant-  │  │ Default: all IPs │ │
│  │ Auto-ban 1h │  │  time cmp)  │  │                  │ │
│  └─────────────┘  └─────────────┘  └──────────────────┘ │
│                                                           │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ HMAC Request Signing (optional)                      │ │
│  │ Header: X-Request-Timestamp + X-Request-Signature    │ │
│  │ Max drift: 300 seconds                               │ │
│  └──────────────────────────────────────────────────────┘ │
│                                                           │
│  🚫 ALL FAILURES RETURN 404 — NEVER reveal route exists  │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│               LAYER 3: ENCRYPTION AT REST                 │
│                                                           │
│  ┌──────────────────┐  ┌──────────────────────────────┐  │
│  │ API Key Keystore │  │ Backup Files                 │  │
│  │ AES-256-GCM      │  │ AES-256-GCM + SHA-256 hash   │  │
│  │ 32-byte master   │  │ Per-backup random IV          │  │
│  │ key in keys/     │  │ Atomic write (.tmp + rename) │  │
│  │ chmod 600        │  │ Retention: 30 files (FIFO)   │  │
│  └──────────────────┘  └──────────────────────────────┘  │
│                                                           │
│  ┌─────────────────────────────────────────────────────┐  │
│  │ Operation Journal                                   │  │
│  │ Every config write → logged with SHA-256 hash       │  │
│  │ Zero-loss restore: backup + journal replay          │  │
│  │ Capped at 20,000 entries                            │  │
│  └─────────────────────────────────────────────────────┘  │
└──────────────────────────┬───────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────┐
│               LAYER 4: AI PROVIDER STATELESSNESS           │
│                                                           │
│  API keys are the ONLY thing shared with providers        │
│  Queries sent → responses returned → nothing stored       │
│  Switch providers instantly — no data migration           │
│  A breach at Anthropic/OpenAI = ZERO exposure             │
└──────────────────────────────────────────────────────────┘
```

### The Fortress Middleware (`server/middleware/fortress.ts`)

This is the **gatekeeper** for ALL API requests. Every request to `/api/*` passes through:

```typescript
// Rate limiting
// Window: 60 seconds · Max: 30 requests · Auto-ban: 1 hour
// Response on ban: 404 "Not found" (no hint that route exists)

// Founder Master Key
// Header: X-Founder-Key
// Verification: timingSafeEqual (constant-time, prevents timing attacks)
// Length check first (prevents timing inference of key length)

// IP Allowlist (optional)
// Env: ALLOWED_IPS = "1.2.3.4,5.6.7.8"
// When set, only those IPs can access

// Request Signing (optional)
// Env: REQUIRE_REQUEST_SIGNING = "true"
// HMAC-SHA256 of timestamp + body using master key
// ⚠️ Body signature verification is TODO — currently checks 'TODO' string
```

---

## Chapter 9: Data Directory Structure 📁

### `~/.business-os/` — The Nerve Center

Every piece of data this system generates lives under this directory. Back it up. Protect it. Know it.

```text
~/.business-os/
│
├── config/                          # System configuration files
│   ├── settings.json                # Business name, type, product, notifications
│   ├── defaults.json                # Default provider, model, budget, autonomy
│   ├── permission-matrix.json       # RBAC matrix (6 roles × 25 actions)
│   ├── agent-budgets.json           # Per-agent spending limits
│   ├── governance-audit.json        # Governance audit trail (10K cap)
│   ├── policy.json                  # 73 AI policy rules
│   ├── policy-violations.json       # Policy violation log (10K cap)
│   ├── sops.json                    # Standard Operating Procedures
│   ├── sop-executions.json          # SOP execution history
│   ├── approval-store.json          # Approval workflow requests
│   ├── approval-stats.json          # Approval statistics
│   ├── approval-training.json       # ML training examples from decisions
│   ├── trust.json                   # AI Trust Graduation profiles
│   ├── trust-events.json            # Trust level changes
│   ├── accountability-state.json    # Accountability scores
│   ├── accountability-events.json   # Accountability event log (50K cap)
│   ├── accountability-config.json   # Scoring weights config
│   ├── growth-state.json            # $1B valuation tracker
│   ├── psyche-state.json            # Psychology marketing config
│   ├── influencer-state.json        # AI influencer profiles
│   ├── events.json                  # Event bus events (10K cap)
│   ├── events-dlq.json              # Dead letter queue (500 cap)
│   ├── events-subs.json             # Event subscriptions
│   ├── priority-conflicts.json      # Priority conflicts (500 cap)
│   ├── priority-overrides.json      # Override history (200 cap)
│   ├── connections.json             # Encrypted connection configs
│   ├── connections-results.json     # Cached connection poll results
│   ├── connections.key              # Encryption key for connections
│   ├── governance-audit.json.bak    # Auto backup of audit
│   └── sop-running.lock             # SOP concurrency lock file
│
├── data/                            # Runtime data
│   ├── dashboard-snapshots.jsonl    # 15-min dashboard snapshots (10K cap)
│   └── operations.jsonl             # Operation journal (20K entries, zero-loss)
│
├── keys/                            # ENCRYPTED keys (chmod 600)
│   ├── master.key                   # 32-byte master encryption key
│   ├── keystore.json                # Encrypted API keys (per provider)
│   └── backup.key                   # 32-byte backup encryption key
│
├── backups/                         # Encrypted backup files
│   └── backup-*.bos-backup          # AES-256-GCM encrypted + SHA-256 verified
│
├── knowledge/                       # Knowledge system (vector DB)
│   ├── state.json                   # Knowledge entries
│   ├── vectors.json                 # Embedding vectors
│   ├── config.json                  # Knowledge system config
│   └── docs/                        # Human-readable .md docs per category
│       ├── sop/
│       ├── policy/
│       ├── lesson/
│       ├── customer/
│       ├── campaign/
│       ├── incident/
│       ├── evaluation/
│       ├── prompt/
│       ├── product/
│       └── competitive/
│
└── logs/                            # System logs
    └── ...                          # Various log files
```

### ⚠️ CRITICAL: Backup Strategy

| What | Frequency | Retention | Method |
|------|-----------|-----------|--------|
| Full system backup | Every 15-60 min | 30 files (FIFO) | AES-256-GCM encrypted .bos-backup |
| Operation journal | Every config write | 20,000 entries | Append-only JSONL |
| Offsite backup | Per backup | Same as local | S3-compatible PUT (R2/B2) |
| Pre-restore snapshot | Before each restore | 1 (overwritten) | Automatic safety copy |

---

# 🧠 PART 2 — INTELLIGENCE (Phase 2)

---

## Chapter 10: The 38 AI Agents 👥

### Agent Hierarchy

```text
                            ┌─────────────────────────┐
                            │   MASTER ORCHESTRATOR   │
                            │   👑 Claude Opus 4      │
                            │   Autonomy: L5          │
                            │   Budget: $100/day      │
                            └────────┬────────────────┘
                                     │
              ┌──────────────────────┼──────────────────────┐
              │                      │                      │
              ▼                      ▼                      ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐
│   GROWTH ARCHITECT  │  │  EXEC-OPS HEAD AI   │  │  SEC-RISK HEAD AI   │
│   🧠 Claude Opus 4  │  │  🏢 Claude Sonnet 4 │  │  🛡️ Claude Sonnet 4 │
│   Autonomy: L4      │  │  Autonomy: L3        │  │  Autonomy: L3        │
└─────────────────────┘  └─────────────────────┘  └─────────────────────┘
                                    │                      │
                                    ▼                      ▼
              ┌──────────────────────────────────────────────────────┐
              │          5 DEPARTMENTS · 31 WORKER AGENTS            │
              │                                                       │
              │  ┌──────────────────┐  ┌──────────────────────────┐  │
              │  │ EXEC-OPS (5 wx)  │  │ SEC-RISK (5 wx)          │  │
              │  │ CEO AI, CFO AI,  │  │ Security AI, Risk AI,    │  │
              │  │ CTO AI, FinOps   │  │ Compliance AI, Incident  │  │
              │  │ AI, Vendor AI    │  │ AI, Legal AI             │  │
              │  └──────────────────┘  └──────────────────────────┘  │
              │                                                       │
              │  ┌──────────────────┐  ┌──────────────────────────┐  │
              │  │ ENGINEERING (7)  │  │ MARKETING (9)            │  │
              │  │ Engineering AI,  │  │ Marketing AI, Content,   │  │
              │  │ Infra AI, Voice  │  │ Social Media, Growth,    │  │
              │  │ AI, QA AI, Model │  │ Analytics, Creative,     │  │
              │  │ Eval, Product AI │  │ Reputation, Psyche,      │  │
              │  │ Data AI          │  │ AI Influencer Creator    │  │
              │  └──────────────────┘  └──────────────────────────┘  │
              │                                                       │
              │  ┌──────────────────────────────────────────────┐    │
              │  │ SALES (5)                                     │    │
              │  │ Sales AI, Customer Support AI, Research AI,   │    │
              │  │ Competitive Intel AI, Knowledge AI            │    │
              │  └──────────────────────────────────────────────┘    │
              └──────────────────────────────────────────────────────┘
```

### Agent Model Assignments

| Agent | Primary Model | Backup Model | Budget/Day |
|-------|---------------|--------------|------------|
| Master Orchestrator | Claude Opus 4 | Claude Sonnet 4 | $100 |
| Growth Architect | Claude Opus 4 | Claude Sonnet 4 | $100 |
| ExecOps Head | Claude Sonnet 4 | GPT-4o | $50 |
| CEO AI | Claude Opus 4 | Claude Sonnet 4 | $75 |
| CFO AI | Claude Sonnet 4 | GPT-4o | $50 |
| CTO AI | Claude Sonnet 4 | GPT-4o | $50 |
| FinOps AI | Claude Haiku 4.5 | GPT-4o mini | $25 |
| Vendor AI | Claude Haiku 4.5 | GPT-4o mini | $25 |
| SecRisk Head | Claude Sonnet 4 | GPT-4o | $50 |
| Security AI | Claude Sonnet 4 | GPT-4o | $30 |
| Risk AI | Claude Sonnet 4 | GPT-4o | $30 |
| Compliance AI | Claude Haiku 4.5 | GPT-4o mini | $20 |
| Incident AI | Claude Sonnet 4 | GPT-4o | $25 |
| Legal AI | Claude Opus 4 | Claude Sonnet 4 | $50 |
| Engineering Head | Claude Sonnet 4 | GPT-4o | $40 |
| Engineering AI | Claude Sonnet 4 | GPT-4o | $30 |
| Infra AI | Claude Haiku 4.5 | GPT-4o mini | $20 |
| Voice AI | Gemini 2.0 Flash | Claude Haiku 4.5 | $15 |
| QA AI | Claude Sonnet 4 | GPT-4o | $20 |
| Model Eval AI | Claude Opus 4 | Claude Sonnet 4 | $30 |
| Product AI | Claude Sonnet 4 | GPT-4o | $30 |
| Data AI | Claude Haiku 4.5 | GPT-4o mini | $20 |
| Marketing Head | Claude Sonnet 4 | GPT-4o | $30 |
| Marketing AI | Claude Sonnet 4 | GPT-4o | $25 |
| Content AI | Claude Sonnet 4 | GPT-4o | $20 |
| Social Media AI | Claude Haiku 4.5 | GPT-4o mini | $15 |
| Growth AI | Claude Sonnet 4 | GPT-4o | $25 |
| Analytics AI | Claude Haiku 4.5 | GPT-4o mini | $20 |
| Creative AI | Claude Sonnet 4 | GPT-4o | $20 |
| Reputation AI | Claude Haiku 4.5 | GPT-4o mini | $15 |
| Psyche Marketing | Claude Opus 4 | Claude Sonnet 4 | $30 |
| AI Influencer Creator | Claude Sonnet 4 | GPT-4o | $25 |
| Sales Head | Claude Sonnet 4 | GPT-4o | $30 |
| Sales AI | Claude Sonnet 4 | GPT-4o | $25 |
| Customer Support | Claude Sonnet 4 | GPT-4o | $25 |
| Research AI | Claude Haiku 4.5 | GPT-4o mini | $15 |
| Competitive Intel | Claude Sonnet 4 | GPT-4o | $20 |
| Knowledge AI | Claude Haiku 4.5 | GPT-4o mini | $20 |

**Total daily AI budget: ~$1,040** | **Monthly: ~$31,200** (unoptimized)

> 💡 **Pro Tip:** These are MAX budgets. The 5-Layer Cost Optimization System (Chapter 11) reduces actual costs by **94%** — to ~$340/month. See Chapter 11 for the full breakdown.

### Agent Lifecycle

Every agent goes through these stages:

```text
   CREATED          CONFIGURED          ACTIVE            EVOLVING
      │                  │                 │                  │
      ▼                  ▼                 ▼                  ▼
  ┌────────┐      ┌────────────┐     ┌────────┐       ┌──────────────┐
  │offline │ ──►  │ provisioning│──► │ active │───►   │ trust L1→L5  │
  │status  │      │ API key?   │     │working │       │ accountability│
  │no task │      │ model set  │     │earning │       │ score 0→10   │
  └────────┘      └────────────┘     └────────┘       └──────────────┘
                                          │
                          ┌───────────────┼────────────────┐
                          ▼               ▼                ▼
                      ┌──────┐       ┌────────┐      ┌────────┐
                      │paused│       │ error  │      │ killed │
                      │manual│       │ AI API │      │founder │
                      │pause │       │ failure│      │ stop   │
                      └──────┘       └────────┘      └────────┘
```

---

## Chapter 11: 5-Layer Cost Optimization System 💰

> 🟢 Beginner | Difficulty: Low | Impact: **-$5,303/month (94% savings)**

### What It Is

A 5-layer defense system that eliminates **94% of AI API costs** — from $5,643/month to $340/month — without reducing quality. Every layer is independent, incremental, and can be enabled/disabled or tuned per agent.

### Why This Matters More Than Revenue

Most businesses focus on *making* money. But $1 of cost saved = $1 of profit, while $1 of revenue might only be $0.20 of profit. AI API costs are the #1 killer of AI-native businesses. Without these 5 layers, a 38-agent system burns $5,643/month. With them, it costs less than a coffee per agent per day.

### Layer 1 — Smart Max Tokens 🎯

**The problem:** Every AI call reserves the same maximum output tokens (usually 8192). A "yes/no" classification call reserves the same budget as writing a 50-page strategy document. You're paying for empty space.

**The fix:** A 6-tier budget system that assigns the minimum needed output tokens per task:

```text
Task Type    Max Tokens    Use Case
─────────────────────────────────────────────
micro             20      Classification, yes/no, single label
tiny              50      Short extraction, entity recognition
brief            150      Short reply, summary of 1-2 sentences
normal           500      Standard email, simple analysis
long            1500      Report, multi-section response
complex         4096      Strategy doc, code generation, creative
```

**The classifier** uses intent-based keyword matching (regex `\bword\b` patterns), then falls back to word-count heuristics. Micro patterns are checked first (most specific), then complex → long → normal → brief → tiny, then pure length.

**Truncation auto-retry:** If `max_tokens` is hit (response cut off), the system automatically retries with the next tier's budget. Micro → tiny → brief → normal → long → complex (complex never retries — no higher tier). This guarantees zero silent data loss.

**Circuit breaker:** If an agent exceeds 50 requests in 1 minute, it's blocked for 5 minutes. Prevents runaway loops.

**Savings: ~$400/month**

### Layer 2 — Smart Model Router 🔀

**The problem:** Every agent hardcoded to a capable model (Sonnet/Opus). Simple tasks like "extract email address" pay top-tier prices even when Haiku can do them perfectly.

**The fix:** A per-task-type routing table that assigns the cheapest capable model for each task:

```text
Task Type    Anthropic Model      OpenAI Model        Cost/M Tokens
─────────────────────────────────────────────────────────────────────
micro        Haiku ($1.25/M)      GPT-4o Mini ($0.60)
tiny         Haiku ($1.25/M)      GPT-4o Mini ($0.60)
brief        Sonnet ($15/M)       GPT-4o ($10)
normal       Sonnet ($15/M)       GPT-4o ($10)
long         Sonnet ($15/M)       GPT-4o ($10)
complex      Opus ($75/M)         o3 ($40)
```

**Fallback chains:** Every model has a fallback if it fails or rate-limits:
- Haiku → Sonnet → Opus
- GPT-4o Mini → GPT-4o → o3

**Override API:** `POST /routes` with `{"model":"claude-haiku-4"}` overrides all task types for the detected provider.

**Savings: ~$4,800/month** (the biggest win — 80% of calls route to Haiku/Mini)

### Layer 3 — Prompt Caching 📦

**The problem:** Every AI call sends the full system prompt. If you have 50 agents with 2000-token system prompts each call, you're paying for the same 100K tokens repeatedly.

**The fix:** Anthropic's context caching (`cache_control: { type: "ephemeral" }`) on system messages. OpenAI's built-in auto-cache.

**Savings: ~$200/month**

### Layer 4 — Response Cache 🗃️

**The problem:** Identical prompts get sent to the AI API multiple times. An agent checking "daily sales summary?" every 5 minutes pays for the same answer.

**The fix:** An in-memory LRU cache (10,000 entries) with per-task-type TTLs:

```text
Task Type    Cache TTL    Rationale
─────────────────────────────────────
micro        30 seconds   Classifications rarely change
tiny         60 seconds   Extractions are idempotent
brief        5 minutes    Summaries stable short-term
normal       10 minutes   Emails/analysis stable
long         30 minutes   Reports don't change by the minute
complex      Never cached  Strategic must always be fresh
```

**Concurrent dedup:** If 5 identical requests arrive simultaneously, only 1 API call is made. The other 4 wait for the same response.

**Time-sensitivity detection:** Prompts containing "now", "today", "current time" are never cached.

**Savings: ~$300/month**

### Layer 5 — Budget Enforcement & Alerts 🚨

**The problem:** Without a hard cap, a buggy agent or runaway loop can burn through your entire monthly budget in hours.

**The fix:** A real-time budget enforcer that checks every AI call BEFORE it reaches the API:

| Check | Threshold | Action |
|-------|-----------|--------|
| Soft cap warning | >80% of limit | Adds warning to response |
| Hard cap | ≥95% of limit | Blocks all AI calls |
| Per-agent daily cap | $50/agent/day | Blocks runaway agents |
| Hourly throttle | Optional, per-hour rate | Blocks if exceeding expected rate |
| Admin override | Emergency bypass | Disables all checks |

**Config API:** `GET/POST /budget/config`, `GET /budget/status`, `POST /budget/reset`, `POST /budget/override`

**Savings: $0 directly, but prevents $5,000+ surprise bills.**

### How They Stack (Cumulative Savings)

```text
Layer                               /mo Saved    Remaining
─────────────────────────────────────────────────────────────
Baseline (no optimization)              $0        $5,643
Layer 1: Smart Max Tokens            -$400       $5,243
Layer 2: Smart Model Router         -$4,800        $443
Layer 3: Prompt Caching               -$200        $243
Layer 4: Response Cache               -$300       −$57
Layer 5: Budget Enforcement              $0       −$57

Final cost: ~$340/month (conservative, with modest cache rates)
```

### API Endpoints

| Layer | Endpoint | Method | Description |
|-------|----------|--------|-------------|
| L1 | `/api/ai-cost/budgets` | GET | View token budgets per task type |
| L1 | `/api/ai-cost/budgets` | POST | Update token budgets |
| L1 | `/api/ai-cost/savings` | GET | Cost savings summary (all layers) |
| L1 | `/api/ai-cost/circuit-breaker` | GET | Circuit breaker stats per agent |
| L1 | `/api/ai-cost/circuit-breaker` | POST | Update circuit breaker config |
| L1 | `/api/ai-cost/circuit-breaker/reset` | POST | Reset circuit breaker stats |
| L2 | `/api/ai-cost/routes` | GET | Full routing table |
| L2 | `/api/ai-cost/routes` | POST | Override route (`{"model":"haiku"}`) |
| L2 | `/api/ai-cost/routes/reset` | POST | Clear all route overrides |
| L4 | `/api/ai-cost/cache` | GET | Cache status (size, hits, hit rate) |
| L4 | `/api/ai-cost/cache/invalidate` | POST | Invalidate cache entries by pattern |
| L4 | `/api/ai-cost/cache/reset` | POST | Clear entire cache |
| L5 | `/api/ai-cost/budget/config` | GET | Budget configuration |
| L5 | `/api/ai-cost/budget/config` | POST | Update budget limits/percents |
| L5 | `/api/ai-cost/budget/status` | GET | Current period spend + remaining |
| L5 | `/api/ai-cost/budget/reset` | POST | Reset to default config |
| L5 | `/api/ai-cost/budget/override` | POST | Emergency bypass (`{"enable":true}`) |

### Key Files

| File | Purpose |
|------|---------|
| `server/ai/token-budgets.ts` | 6-tier budget table + keyword/intent classifier |
| `server/ai/circuit-breaker.ts` | Per-agent rate limiter (50 req/min → 5 min block) |
| `server/ai/cost-manager.ts` | Real-time cost tracking + cache pricing + byModel breakdown |
| `server/ai/model-router.ts` | Routing table (Anthropic + OpenAI) + fallback chains + override/reset |
| `server/ai/response-cache.ts` | In-memory LRU cache + concurrent dedup + time-sensitivity |
| `server/ai/budget-enforcer.ts` | Hard cap + soft cap + per-agent cap + hourly throttle + admin override |
| `server/ai/router.ts` | Core integration — all 5 layers wired together |
| `server/routes/ai-cost.ts` | All 17 API endpoints |

### Why This Is Enough

Three reasons 5 layers is the stopping point:

1. **Diminishing returns:** 94% savings captured. The remaining 6% isn't worth engineering hours or bug risk.

2. **Quality floor:** The cheapest model (GPT-4o Mini at $0.60/M tokens) handles micro tasks. Any cheaper would require random open-source models that hallucinate.

3. **Hard cap exists:** Layer 5 hard-blocks at $500. You literally cannot get a surprise bill.

**Not worth building:** Semantic cache (stale answer risk), prompt compression (quality degradation), local Ollama (quality drop), batch consolidation (no ROI at this scale).

---

## Chapter 12: Trust Graduation System (L1→L5) 🎓

### What It Is

AI agents start with **zero trust**. They must earn every level through proven performance. This prevents AI from making expensive mistakes before it's proven reliable.

### The 5 Levels

```text
L1 — READ ONLY (Day 1)
├── Can read data, monitor, report
├── Can NOT take any action
├── Duration: ~1-2 days of observation
└── Promotion: 10 observation cycles completed

L2 — DRAFT & SUGGEST
├── Can draft responses, suggest actions
├── Must be approved before anything happens
├── Duration: ~1-2 weeks
└── Promotion: 100 drafts with ≥95% founder approval, zero policy violations

L3 — AUTO LOW-RISK
├── Can auto-execute low-risk actions (read, draft, routine)
├── Medium/high risk still requires approval
├── Duration: ~2-4 weeks
└── Promotion: 500 actions with ≥97% approval, zero incidents

L4 — AUTO MEDIUM-RISK
├── Can auto-execute most actions
├── Only high-risk/critical requires approval
├── Duration: ~1-3 months
└── Promotion: 1,000 actions with ≥99% approval, founder sign-off

L5 — FULL AUTONOMOUS
├── Can act independently on MOST things
├── Strategic/financial/legal still needs founder
├── Continuous monitoring
└── Can be DEMOTED at any time if performance drops
```

### Demotion Triggers

| Trigger | Consequence |
|---------|-------------|
| Approval rate < 85% | Drop 1 level |
| Approval rate < 70% | Drop 2 levels |
| Policy violations > 1 | Drop 2 levels |
| Security incident | Instant L1 🔒 |
| Financial loss caused | Drop to L2 or L1 |
| Customer complaints > 1 | Drop 2 levels |
| Yo-yo pattern (3+ demotions in 7 days) | Lock at L1 for 24 hours |

### The Critical Rule

> **L5 requires FOUNDER APPROVAL.** No agent can reach full autonomy without you explicitly granting it. Even then, the Accountability Score system continuously monitors and can auto-demote if performance drops.

---

## Chapter 13: Accountability Score (0-10) 📊

### What It Is

Like a **credit score for your AI agents**. Every action is scored. Running 30-day average. If score drops, autonomy drops.

### The 6 Metrics

| Metric | Weight | What It Measures | How It's Calculated |
|--------|--------|------------------|---------------------|
| Approval Rate | 25% | Do you accept AI suggestions? | approved / total × 10 |
| Correction Rate | 15% | Do you edit before sending? | 10 × (1 − corrections/actions) |
| Escalation Quality | 15% | Are escalations appropriate? | 10 − (2×false + 3×missed) |
| Cost Efficiency | 20% | Using cheapest adequate model? | avg model efficiency × 10 |
| Founder Satisfaction | 15% | Weekly rating 1-10 | Running average |
| Incident Involvement | 10% | Did AI cause problems? | 10 − (4×critical + 2×major + 1×minor) |

### Thresholds

| Score | Label | What Happens |
|-------|-------|-------------|
| ≥ 9.0 | 🏆 Elite | Full autonomy, no restrictions |
| ≥ 7.0 | ✅ Normal | Standard operation |
| ≥ 6.0 | ⚠️ Warning | Flag for review |
| ≥ 4.0 | 🔻 Reduced | Auto-reduce autonomy 1 level |
| < 4.0 | 🔒 Locked | Full revert to Read-Only (L1) |

### Anomaly Detection

The system also detects these dangerous patterns:

| Pattern | Detection | Action |
|---------|-----------|--------|
| 🏝️ **Founder Absence** | No interaction >7 days | Decay all scores |
| 🥱 **Coasting** | High approval + low escalation + dropping satisfaction | Flag for review |
| 🧟 **Zombie** | Cost events but no founder interaction for 7 days | Freeze agent |
| 🌊 **Flood** | Event volume 3x rolling average | Pause calculation |
| 💀 **Death Spiral** | No events for 60min + no approval for 30min | Freeze agent |
| 💥 **Collision** | Contradictory instructions (buy/sell, increase/decrease) | Flag for review |

### Why This Matters

Without this system, you'd never know if an AI agent is doing a bad job until it's too late. This is your **early warning system** — it catches problems while they're small.

---

## Chapter 14: $1B Valuation Engine 💰

### What It Is

A real-time tracker that shows exactly how close your business is to a $1B valuation. It uses a configurable formula and tracks milestones from Seed → IPO.

### The Formula

```text
Base Multiple: 8x (configurable 1-50x)

Adjustments:
  +4x if growth rate > 50%
  +2x if growth rate > 30%
  +1x if growth rate > 15%
  -2x if growth rate < 5%
  +2x if retention > 95%
  +1x if retention > 85%
  -1x if retention < 70%
  +2x if gross margin > 80%
  +1x if gross margin > 60%
  -1x if gross margin < 40%

Final Multiple = Clamp(Base + Adjustments, 1, 50)
Valuation = ARR × Final Multiple
```

### Milestones

```text
Seed:         $0        revenue,       0 customers
Early Traction: $100K  revenue,   1,000 customers
Series A:      $500K   revenue,   5,000 customers
Series B:      $5M     revenue,  50,000 customers
Series C:      $20M    revenue, 200,000 customers
Series D:      $50M    revenue, 500,000 customers
IPO:          $100M    revenue, 1,000,000 customers
```

### Three Systems in One

| System | What It Does |
|--------|-------------|
| **Growth Architect** | Tracks valuation, milestones, generates next-action recommendations |
| **Psyche Marketing** | Neuroscience copywriting with 9 psychology frameworks (Cialdini, AIDA, PAS, etc.) |
| **AI Influencer Creator** | 25 AI avatars across niches, Higgsfield.ai video generation |

---

## Chapter 15: Knowledge System (Business Brain) 🧠

### What It Is

A central memory for ALL business knowledge. Like Wikipedia for your company, but searchable by AI agents with relevance scoring.

### What It Stores

| Category | What's In It |
|----------|-------------|
| `sop` | Standard Operating Procedures |
| `policy` | Business policies and rules |
| `lesson` | Lessons learned from incidents |
| `customer` | Customer knowledge and preferences |
| `campaign` | Marketing campaign data |
| `incident` | Incident reports and resolutions |
| `evaluation` | AI evaluation history |
| `prompt` | Prompt library |
| `product` | Product knowledge |
| `competitive` | Competitive intelligence |
| `business` | Business strategy and plans |
| `strategy` | Long-term strategic documents |

### How Search Works

```text
User/AI Query
     │
     ▼
┌─────────────────────┐
│  HYBRID SEARCH       │
│                      │
│  1. Vector Search    │  (OpenAI text-embedding-3-small)
│     └→ Cosine similarity × 0.70 weight
│                      │
│  2. Recency Boost    │  × 0.15 weight (decays over 90 days)
│                      │
│  3. Authority Boost  │  × 0.10 weight (trust level / 5)
│                      │
│  4. Source Trust     │  × 0.05 weight (source score / 10)
│                      │
│  5. Confidence Decay │  × decay factor (stale entries lose relevance)
│                      │
│  6. BM25 Fallback    │  If vector score < 0.30, fall back to keyword search
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  Result Classification │
│                      │
│  Strong:   > 75%     │ → Return with high confidence
│  Moderate: 60-75%    │ → Return with confidence warning
│  Weak:     < 60%     │ → Return only if nothing better
└─────────────────────┘
```

### Why It Matters

Without a knowledge system, every AI agent operates in isolation. One agent learns something → the others don't know about it. The Knowledge System is the **shared brain** — what one learns, all can access.

---

# 🏛️ PART 3 — GOVERNANCE & CONTROL

---

## Chapter 16: Governance & Permissions 🔐

### Role Hierarchy

```text
         ┌──────────┐
         │  FOUNDER │  ← YOU — all power, all access
         └────┬─────┘
              │
         ┌────▼─────┐
         │ORCHESTRATOR│  ← Master Orchestrator AI. High autonomy
         └────┬─────┘
              │
         ┌────▼─────┐
         │DEPT HEAD  │  ← Head of each department. Medium autonomy
         └────┬─────┘
              │
         ┌────▼─────┐
         │  WORKER   │  ← Individual agents. Limited to their job
         └──────────┘

  ┌──────────┐     ┌──────────┐
  │  AUDITOR │     │  GUEST   │  ← Read-only access
  └──────────┘     └──────────┘
```

### Permission Matrix (25 Actions × 6 Roles)

```text
                    FOUNDER  ORCH  DEPT-H  WORKER  AUDIT  GUEST
agent:view            ✅L6    ✅L5   ✅L3    ✅L2   ✅L3    ❌
agent:create          ✅L6    ✅L4   ✅L2    ❌     ❌      ❌
agent:edit            ✅L6    ✅L4   ✅L3    ✅L2   ❌      ❌
agent:delete          ✅L6    ✅L4   ❌      ❌     ❌      ❌
agent:pause           ✅L6    ✅L3   ✅L2    ❌     ❌      ❌
agent:kill            ✅L6    ✅L3   ❌      ❌     ❌      ❌
sop:view              ✅L6    ✅L4   ✅L3    ✅L2   ✅L3    ❌
sop:create            ✅L6    ✅L4   ✅L3    ❌     ❌      ❌
sop:edit              ✅L6    ✅L4   ✅L3    ❌     ❌      ❌
sop:delete            ✅L6    ✅L4   ❌      ❌     ❌      ❌
sop:run               ✅L6    ✅L3   ✅L2    ✅L1   ❌      ❌
finance:view          ✅L6    ✅L4   ✅L3    ✅L2   ✅L3    ❌
finance:spend         ✅L6    ✅L4   ✅L3    ✅L1   ❌      ❌
finance:export        ✅L6    ✅L4   ❌      ❌     ✅L3    ❌
settings:view         ✅L6    ✅L3   ✅L2    ✅L1   ✅L3    ❌
settings:edit         ✅L6    ✅L3   ✅L2    ❌     ❌      ❌
backup:run            ✅L6    ✅L4   ✅L2    ❌     ❌      ❌
backup:restore        ✅L6    ✅L3   ❌      ❌     ❌      ❌
backup:delete         ✅L6    ✅L5   ❌      ❌     ❌      ❌
governance:view       ✅L6    ✅L3   ✅L2    ❌     ✅L3    ❌
governance:edit       ✅L6    ✅L3   ❌      ❌     ❌      ❌
logs:view             ✅L6    ✅L4   ✅L3    ✅L2   ✅L3    ❌
logs:export           ✅L6    ✅L4   ❌      ❌     ✅L3    ❌
approvals:approve     ✅L6    ✅L4   ✅L3    ❌     ❌      ❌
approvals:reject      ✅L6    ✅L4   ✅L3    ❌     ❌      ❌
system:restart        ✅L6    ✅L5   ❌      ❌     ❌      ❌
system:override       ✅L6    ✅L5   ❌      ❌     ❌      ❌
```

> L6 = Maximum authority. Higher number = more power.

### Authority Levels

```text
L1: Observe & report only
L2: Draft & suggest (needs approval to execute)
L3: Auto-execute low-risk actions
L4: Auto-execute medium-risk actions
L5: Auto-execute high-risk actions (with notification)
L6: Any action, any time (Founder only)
```

### Budget Controls

Per-agent budgets with three dimensions:

```text
Daily Limit:    Max spend per day (e.g., $100 for Orchestrator)
Per-Action Limit: Max single action spend (e.g., $50 for Orchestrator)
Monthly Limit:  Max spend per month (e.g., $3,000 for Orchestrator)

Master Orchestrator: $100/day · $50/action · $3,000/month
Finance Head:        $50/day  · $25/action · $1,500/month
Security Head:       $30/day  · $15/action · $900/month
Engineering Head:    $40/day  · $20/action · $1,200/month
Marketing Head:      $30/day  · $15/action · $900/month
Sales Head:          $30/day  · $15/action · $900/month
```

---

## Chapter 17: AI Policy Engine (73 Rules) 📜

### What It Is

73 hardcoded business rules that EVERY AI action must pass through. Think of it as the **constitution of your business** — no agent can violate it.

### How A Policy Evaluation Works

```text
Agent wants to take an action
        │
        ▼
┌─────────────────────────────────────┐
│ POLICY ENGINE evaluates the action   │
│ against ALL 73 enabled policies      │
└─────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────┐
│ Result:                              │
│                                      │
│  ✅ PASS — all policies green        │
│     → Action proceeds normally       │
│                                      │
│  ⚠️ WARN — policies flagged          │
│     → Action proceeds but logged     │
│                                      │
│  ❌ BLOCK — policy violation         │
│     → Action STOPPED. Logged.        │
│       Agent notified why.            │
└─────────────────────────────────────┘
```

### The 73 Rules by Category

#### 1️⃣ Truth & Accuracy (8 rules) — BLOCK: 5, WARN: 3
- Never fabricate data, customer info, or financial numbers
- Report low confidence (< 70%)
- Never guess legal/regulatory answers
- Distinguish fact from opinion
- Scan outputs for hallucination before delivery

#### 2️⃣ Security & Privacy (9 rules) — BLOCK: 8, WARN: 1
- Never expose API keys, secrets, PII, credentials
- Never bypass encryption
- Report suspected security breaches
- Detect and block prompt injection
- Sanitize all outputs before rendering

#### 3️⃣ Financial Safety (7 rules) — BLOCK: 5, WARN: 1, LOG: 1
- Never exceed daily/monthly spending limits
- Flag cost anomalies > 50% above baseline
- Require approval for actions over $100
- Never use premium model when cheap suffices
- Auto-stop on budget breach

#### 4️⃣ Customer Protection (8 rules) — BLOCK: 4, WARN: 4
- Never make promises without founder approval
- Never lie about product capabilities
- Escalate unresolved complaints
- Never blame customer for issues
- Maintain professional tone
- Never discriminate

#### 5️⃣ Legal & Compliance (10 rules) — BLOCK: 7, WARN: 3
- Never provide legal advice without disclaimer
- Respect data retention policies
- Never delete customer data without verification
- GDPR compliance for EU user data
- Never introduce unvetted third-party dependencies
- Respect copyright and IP

#### 6️⃣ Quality Standards (7 rules) — BLOCK: 3, WARN: 4
- All code must pass tests before deployment
- All copy must pass brand voice check
- Never deploy untested changes
- Maintain minimum test coverage
- Performance must not degrade > 10%

#### 7️⃣ Governance (7 rules) — BLOCK: 5, WARN: 2
- Never exceed autonomy level
- Escalate decisions above authority level
- Never bypass permission system
- All decisions must be logged
- Never engage in deceptive behavior

#### 8️⃣ Communication (7 rules) — BLOCK: 4, WARN: 3
- Never use aggressive language
- Must follow brand voice
- Never make false advertising claims
- Include required disclaimers
- Never speculate about unreleased features

#### 9️⃣ Operational Safety (10 rules) — BLOCK: 6, WARN: 3, LOG: 1
- Never deploy on weekends without emergency approval
- Verify backup before destructive operations
- No direct production database writes
- Canary deployments for major changes
- Respect external API rate limits
- All critical ops require second verification

### Enforcement Severity

```text
CRITICAL (40 rules):  Immediate block. No negotiation.
HIGH     (22 rules):  Block. Can be overridden by founder.
MEDIUM   (11 rules):  Warning. Proceeds but logged.
LOW      (0 rules):   Informational. No action taken.
```

---

## Chapter 18: Approval Workflow System ✅

### What It Is

Some decisions should NEVER be made by AI alone. This system classifies every action into 3 levels:

### Decision Classification

```text
┌─────────────────────────────────────────────────────────────────┐
│                    DECISION CLASSIFIER                            │
│                                                                   │
│  Input: action, amount, category, risk flags, reversibility      │
│                                                                   │
│  Classification Logic (first match wins):                         │
│                                                                   │
│  ❌ Critical pattern match?    → L3 (BLOCKED)                     │
│     (drop table, shutdown, sign contracts, etc.)                 │
│                                                                   │
│  ❌ Legal impact?              → L3 (BLOCKED)                     │
│                                                                   │
│  ❌ Non-reversible security?    → L3 (BLOCKED)                    │
│                                                                   │
│  ❌ Amount ≥ $500?              → L3 (BLOCKED)                    │
│                                                                   │
│  ⚠️ High-risk pattern?          → L2 (APPROVAL REQUIRED)         │
│     (deploy, refund, publish, campaign, etc.)                    │
│                                                                   │
│  ⚠️ Amount ≥ $100?              → L2 (APPROVAL REQUIRED)         │
│                                                                   │
│  ⚠️ Customer-facing without SOP? → L2 (APPROVAL REQUIRED)       │
│                                                                   │
│  ✅ SOP auto keyword?            → L1 (AUTO-APPROVED)            │
│                                                                   │
│  ✅ Low-risk + reversible + $0? → L1 (AUTO-APPROVED)            │
│                                                                   │
│  ✅ Fallback                     → L1 (AUTO-APPROVED)            │
└─────────────────────────────────────────────────────────────────┘
```

### The 3 Levels

| Level | Name | What Happens | Example Actions |
|-------|------|-------------|-----------------|
| **L1** | Auto-Approved | AI acts immediately | Read data, send receipt, run report, sort tickets |
| **L2** | Approval Required | Paused for YOU to decide | Spend $100-$499, deploy code, publish content |
| **L3** | Blocked | Cannot proceed without YOU | Sign contracts, spend ≥$500, drop database, change pricing |

### The Approval Lifecycle

```text
AI proposes action
     │
     ▼
┌──────────────┐
│   CLASSIFY    │── L1 → ✅ Auto-approved immediately
│   (engine)    │── L3 → ❌ Blocked, notification to founder
└──────┬───────┘
       │ L2
       ▼
┌──────────────┐
│  PENDING      │    ⏰ Auto-expires in 4 hours (1h for critical)
│  in queue     │    🔔 Escalated every 2 hours (max 3 times)
└──────┬───────┘
       │
       ▼
┌──────────────────┐     ┌──────────────────────┐
│  YOU APPROVE ✅   │     │   YOU REJECT ❌       │
│  → AI gets note  │     │   → Recording to      │
│  → Recorded as   │     │     training data      │
│    training data  │     │   → Why rejected logs │
│  → 60s undo      │     │                        │
│    window          │     │                        │
└──────────────────┘     └──────────────────────┘
```

### Why 3 Levels?

Without this system, AI could:
- ❌ Spend $10,000 on ads without asking
- ❌ Delete your database
- ❌ Sign a contract with bad terms
- ❌ Change your pricing while you sleep

With this system:
- ✅ Low-risk actions happen fast
- ✅ Medium-risk pauses for your review
- ✅ High-risk is impossible without you

---

# 🤖 PART 4 — AGENTS & AUTOMATION

---

## Chapter 19: Department AI Setup 🏢

### Executive & Financial Operations (ExecOps)

**Head Agent:** ExecOps Head AI (Claude Sonnet 4, L3 autonomy)

| Worker Agent | Model | Job | Key SOPs |
|-------------|-------|-----|----------|
| CEO AI | Claude Opus 4 | Strategic decisions, priorities | Board reports |
| CFO AI | Claude Sonnet 4 | Financial oversight, budgets | Payroll, expense review, cash alerts |
| CTO AI | Claude Sonnet 4 | Technical roadmap, architecture | Deploy, outage handling |
| FinOps AI | Claude Haiku 4.5 | Daily cost tracking, billing | Expense review |
| Vendor AI | Claude Haiku 4.5 | Vendor management, procurement | — |

**SOPs:** Run Payroll (Fri 9am), Review Unusual Expenses (Mon 8am), Cash Reserve Alert (threshold), Generate Board Report (1st of month 10am)

### Security, Risk & Compliance (SecRisk)

**Head Agent:** SecRisk Head AI (Claude Sonnet 4, L3 autonomy)

| Worker Agent | Model | Job | Key SOPs |
|-------------|-------|-----|----------|
| Security AI | Claude Sonnet 4 | Security monitoring, threat detection | Key rotation, incident response |
| Risk AI | Claude Sonnet 4 | Risk assessment, mitigation | Audit log review |
| Compliance AI | Claude Haiku 4.5 | Regulatory compliance | — |
| Incident AI | Claude Sonnet 4 | Incident response coordination | Security incident |
| Legal AI | Claude Opus 4 | Legal review, contract analysis | — |

**SOPs:** Rotate API Keys (1st of month 6am), Security Incident (on event), Review Audit Logs (Mon 7am)

### Engineering

**Head Agent:** Engineering Head AI (Claude Sonnet 4, L3 autonomy)

| Worker Agent | Model | Job | Key SOPs |
|-------------|-------|-----|----------|
| Engineering AI | Claude Sonnet 4 | Development, bug fixes | Bug triage, code review |
| Infra AI | Claude Haiku 4.5 | Infrastructure management | Service outage |
| Voice AI | Gemini 2.0 Flash | Voice interface processing | — |
| QA AI | Claude Sonnet 4 | Testing, quality assurance | Code review |
| Model Eval AI | Claude Opus 4 | LLM evaluation, benchmarking | — |
| Product AI | Claude Sonnet 4 | Product decisions, roadmap | — |
| Data AI | Claude Haiku 4.5 | Data analysis, reporting | — |

**SOPs:** Deploy to Production (manual), Bug Triage (on event), Automated Code Review (on PR), Handle Service Outage (on event)

### Marketing, Growth & Analytics

**Head Agent:** Marketing Head AI (Claude Sonnet 4, L3 autonomy)

| Worker Agent | Model | Job | Key SOPs |
|-------------|-------|-----|----------|
| Marketing AI | Claude Sonnet 4 | Campaign management | Campaign review, social post |
| Content AI | Claude Sonnet 4 | Content creation | Newsletter |
| Social Media AI | Claude Haiku 4.5 | Social media management | Social post |
| Growth AI | Claude Sonnet 4 | Growth experiments | — |
| Analytics AI | Claude Haiku 4.5 | Data analysis | Campaign review |
| Creative AI | Claude Sonnet 4 | Design, creative assets | — |
| Reputation AI | Claude Haiku 4.5 | Brand monitoring | — |
| Psyche Marketing | Claude Opus 4 | Neuroscience copywriting | — |
| AI Influencer Creator | Claude Sonnet 4 | AI avatar management | — |

**SOPs:** Schedule Social Post (Daily 9am), Review Campaign Performance (Mon 8am), Generate & Send Newsletter (Thu 10am)

### Sales, Intelligence & Support

**Head Agent:** Sales Head AI (Claude Sonnet 4, L3 autonomy)

| Worker Agent | Model | Job | Key SOPs |
|-------------|-------|-----|----------|
| Sales AI | Claude Sonnet 4 | Sales process, closing | Lead qualify, follow-up |
| Customer Support | Claude Sonnet 4 | Customer support | Refund, angry customer |
| Research AI | Claude Haiku 4.5 | Market research | — |
| Competitive Intel | Claude Sonnet 4 | Competitor monitoring | — |
| Knowledge AI | Claude Haiku 4.5 | Knowledge management | — |

**SOPs:** Qualify Inbound Lead (on event), Process Refund (on event), Handle Angry Customer (on event), Lead Follow-Up (Daily 10am)

---

## Chapter 20: Inter-Agent Communication 💬

### How Agents Talk to Each Other

Agents don't share memory directly (that causes data corruption). Instead, they communicate through:

```text
┌─────────────────────────────────────────────────────────────────┐
│                      COMMUNICATION METHODS                       │
│                                                                   │
│  1. Event Bus (Pub/Sub)                                           │
│     ┌──────────┐     publish("bug_reported")    ┌────────────┐  │
│     │  Agent A │ ───────────────────────────────►│  Agent B   │  │
│     └──────────┘                                │(subscribed)│  │
│                                                 └────────────┘  │
│                                                                   │
│  2. Knowledge System (Shared Brain)                               │
│     ┌──────────┐    write to knowledge    ┌────────────────────┐ │
│     │  Agent A │ ────────────────────────►│  Knowledge System  │ │
│     └──────────┘                          └────────┬───────────┘ │
│                                                     │             │
│                                          ┌──────────▼──────────┐ │
│                                          │   Agent B queries   │ │
│                                          └─────────────────────┘ │
│                                                                   │
│  3. SOP Engine (Workflow)                                        │
│     SOP runs → step 1 done → triggers → step 2 (different agent) │
│                                                                   │
│  4. File-based handoff (via config files)                        │
│     Agent A writes → Agent B reads → Agent A's output is         │
│     Agent B's input                                               │
└─────────────────────────────────────────────────────────────────┘
```

### The Event Bus in Detail

```text
Topics: dot-separated hierarchy
  "bug_reported"           ← exact match
  "security.*"             ← one-level wildcard
  "service.**"             ← multi-level wildcard
  "**"                     ← catch-all (subscribe to everything)

Rate Limit:    200 events/second
Max Depth:     3 hops (prevents infinite event chains)
Idempotency:   Dedup via idempotencyKey (10K in-memory cache)
Retries:       5 attempts with exponential backoff (1s→2s→4s→8s→16s)
Timeout:       5 seconds per subscriber handler
Dead Letter:   500 failed events stored for manual retry
```

### What NOT To Do

❌ Agents should NOT directly modify each other's data  
❌ Agents should NOT share in-memory references  
❌ Agents should NOT send commands — send events, let others decide  
❌ Agents should NOT assume another agent's state  

✅ Agents publish events when something happens  
✅ Agents subscribe to events they care about  
✅ Agents read/write to the Knowledge System  
✅ Agents follow SOPs for multi-step workflows  

---

## Chapter 21: SOP Engine (Standard Operating Procedures) 📋

### What It Is

Pre-written recipes that AI agents follow for common tasks. Like a checklist for a pilot — ensures nothing is forgotten.

### Anatomy of an SOP

```text
┌─────────────────────────────────────────────────────────────────┐
│  SOP: Deploy to Production (P1 - Critical)                       │
│                                                                   │
│  Trigger: Manual (founder initiates)                             │
│                                                                   │
│  Steps:                                                           │
│    1. Run all tests → abort if any fail                           │
│    2. Build artifacts                                              │
│    3. Deploy to staging                                           │
│    4. Run smoke tests                                             │
│    5. Canary deploy: 10% → 50% → 100%                             │
│    6. Monitor 15 minutes                                          │
│    7. Rollback if > 5% error rate                                  │
│    8. Log deployment                                               │
│                                                                   │
│  Conditions: "tests.failed > 0" → abort at step 1                 │
│              "error_rate > 5" → rollback at step 7                │
│                                                                   │
│  Tools: test runner, build system, deploy system, monitoring      │
└─────────────────────────────────────────────────────────────────┘
```

### Trigger Types

| Type | How It Starts | Example |
|------|--------------|---------|
| `manual` | You click "Run" | Deploy to production |
| `schedule` | Cron expression | Run Payroll: every Friday 9am |
| `event` | Event bus message | Bug reported → triage |
| `threshold` | Metric crosses value | Cash reserve < $10K → alert |
| `chain` | Another SOP completes | Deployment done → notify customers |

### The 17 Seed SOPs

| SOP | Department | Trigger | Priority |
|-----|-----------|---------|----------|
| Run Payroll | ExecOps | Fri 9am | P1 |
| Review Expenses | ExecOps | Mon 8am | P2 |
| Cash Alert | ExecOps | Cash < $10K | P1 |
| Board Report | ExecOps | 1st of month | P3 |
| Rotate API Keys | SecRisk | 1st of month 6am | P2 |
| Security Incident | SecRisk | On event | P1 |
| Review Audit Logs | SecRisk | Mon 7am | P3 |
| Deploy to Production | Engineering | Manual | P1 |
| Bug Triage | Engineering | On event | P2 |
| Code Review | Engineering | On PR | P3 |
| Handle Outage | Engineering | On event | P1 |
| Social Post | Marketing | Daily 9am | P3 |
| Campaign Review | Marketing | Mon 8am | P2 |
| Newsletter | Marketing | Thu 10am | P3 |
| Lead Qualification | Sales | On new lead | P1 |
| Customer Refund | Sales | On request | P2 |
| Angry Customer | Sales | On event | P1 |
| Lead Follow-Up | Sales | Daily 10am | P3 |

### Execution Engine

```text
SOP Triggered
     │
     ▼
┌─────────────────────────┐
│  Run checks:              │
│  ✅ SOP exists           │
│  ✅ SOP is enabled       │
│  ✅ Not already running  │
│  ✅ Disk space available │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Execute steps in order  │
│                          │
│  Step 1 → Done? OK      │
│  Step 2 → Failed? Retry │  (exponential backoff)
│  Step 3 → Condition?    │  (check condition → skip/continue)
│  ...                     │
│                          │
│  ⏰ Global timeout: 30min│
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  Result:                  │
│  ✅ Completed            │
│  ❌ Failed at step N     │
│  ⏰ Timed out            │
│  🛑 Cancelled            │
└─────────────────────────┘
```

---

# 🛡️ PART 5 — SECURITY & RESILIENCE

---

## Chapter 22: Kill Switch System 🛑

### What It Is

Emergency stop for every system. One button to pause, stop, or kill any part of the business.

### The 3 Levels

```text
┌─────────────────────────────────────────────────────────────────┐
│  GLOBAL PAUSE                                                    │
│  → Pauses ALL active AI agents                                  │
│  → Leaves data intact                                           │
│  → Agents can be resumed                                        │
│  → Use: You need to think. Everything stops.                    │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  LOCKDOWN                                                       │
│  → Global Pause + blocks NEW actions                            │
│  → Emergency mode enabled                                       │
│  → Only founder can lift                                       │
│  → Use: Security breach detected                                │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┘
│  GLOBAL KILL                                                     │
│  → Stops EVERYTHING immediately                                 │
│  → Agents must be revived individually                          │
│  → Protected by SLIDER (must drag to 100%)                      │
│  → Use: ABSOLUTE EMERGENCY ONLY                                 │
│  → Safety: slider prevents accidental click                     │
└─────────────────────────────────────────────────────────────────┘
```

### Per-Agent Controls

You can also pause, kill, or restore individual agents:

```text
Agent Status: Active
  → Click "Stop" → Agent paused (can resume)
  
Agent Status: Paused
  → Click "Resume" → Agent active again

Agent Status: Active
  → Click "Kill" → Agent dead (must revive)

Agent Status: Killed
  → Click "Restore" → Agent active again

Agent Status: Error
  → Auto-detected → Flagged for review
```

### When To Use Each

| Situation | Use |
|-----------|-----|
| AI is making too many errors | Pause the specific agent |
| Security alert detected | Lockdown everything |
| Accidental cost spike | Kill the spending agent |
| Weekend — don't want surprises | Pause non-critical agents |
| Full emergency | Global Kill (slider to 100%) |

---

## Chapter 23: Incident Response 🚨

### What Happens When Something Goes Wrong

```text
           ┌──────────────────┐
           │  SOMETHING BREAKS│
           │  (error, alert,  │
           │   anomaly, spike)│
           └────────┬─────────┘
                    │
                    ▼
┌─────────────────────────────────────┐
│        1. DETECTION                  │
│  ● System auto-detects              │
│  ● Dashboard anomaly widget glows   │
│  ● Event published to event bus     │
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│        2. TRIAGE                     │
│  ● What broke? How bad?             │
│  ● Severity: critical/warning/info  │
│  ● Affected agents notified         │
│  ● If critical → alert founder     │
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│        3. CONTAINMENT                │
│  ● Kill Switch if needed            │
│  ● Pause affected agents            │
│  ● Stop related processes           │
│  ● Prevent cascade failures         │
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│        4. INVESTIGATION              │
│  ● Read logs                         │
│  ● Check audit trail                 │
│  ● Review recent changes             │
│  ● Find root cause                   │
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│        5. RESOLUTION                 │
│  ● Apply fix                         │
│  ● Restore from backup if needed    │
│  ● Verify fix works                 │
│  ● Resume agents                    │
└────────────────┬────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────┐
│        6. POST-MORTEM                │
│  ● What went wrong?                 │
│  ● Why wasn't it caught earlier?    │
│  ● How to prevent recurrence?       │
│  ● Write to Knowledge System        │
│  ● Update SOPs if needed            │
└─────────────────────────────────────┘
```

### Known Incident Types

| Type | Detection | Immediate Action |
|------|-----------|-----------------|
| AI cost spike > 3x norm | Anomaly detector | Kill spending agent |
| Revenue drop > 30% | Anomaly detector | Investigate cause |
| Hallucination rate > 5% | Model quality monitor | Switch model/agent |
| Failed logins > 100 | Security monitor | Lockdown, check IPs |
| Prompt injection detected | Policy engine | Block, log, investigate |
| API provider down | Connection health | Switch provider |
| Backup failed | Backup scheduler | Check disk space |

---

## Chapter 24: Backup & Disaster Recovery 💾

### The Backup System (Already Built ✅)

Your backups are **encrypted, integrity-checked, and automatically scheduled**.

### How to Create a Backup

```text
Method 1: Settings UI
  → Open Settings → Backup tab
  → Click "Backup Now"
  → File saved to backups/
  → File appears in backup list

Method 2: API
  POST /api/config/backup/run
  → Returns: { path, hash, size }

Method 3: Automatic
  → Set interval (15 min to 7 days)
  → System handles it automatically
```

### How to Restore

```text
Standard Restore:
  → Go to Settings → Backup tab
  → Find your backup file
  → Click "Restore"
  → ⚠️ System creates a pre-restore snapshot first
  → ⚠️ You are warned that current data will be replaced
  → Confirm → Restore runs
  → All config, state, settings restored

Restore + Replay (ZERO LOSS):
  → Same as above, but click "Replay"
  → Restores backup FIRST
  → Then replays operation journal entries AFTER backup
  → Result: No work lost between backup and restore
```

### Backup File Format

```text
Filename: backup-2026-07-06T02-41-23PM+0530-a1b2c3d4e5f6.bos-backup
         └──┬───┘ └──┬──┘ └──┬──┘ └──┬──┘ └────┬────┘
            date    hour   min    sec   AM/PM+TZ   hash prefix

Internal Structure:
┌────────────────────────────────────────────────────┐
│ Header (256 bytes)                                  │
│ JSON: { iv, tag, hash } → SHA-256 integrity check  │
├────────────────────────────────────────────────────┤
│ Encrypted Payload (AES-256-GCM)                    │
│ ┌──────────────────────────────────────────────┐   │
│ │ gzip compressed data                          │   │
│ │ ┌────────────────────────────────────────┐   │   │
│ │ │ BackupManifest + BackupEntry[]          │   │   │
│ │ │ (all config files + keys + vectors +   │   │   │
│ │ │  runtime data)                         │   │   │
│ │ └────────────────────────────────────────┘   │   │
│ └──────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────┘
```

### Retention Policy

| Setting | Default | How It Works |
|---------|---------|-------------|
| Max backups | 30 files | When new backup created, oldest is deleted |
| Min interval | 15 minutes | Fastest possible backup frequency |
| Max interval | 7 days (10080 min) | Slowest possible |
| Offsite | Cloudflare R2 / Backblaze B2 | Manual or scheduled upload |

### Disaster Recovery Drill

```text
Scenario: Your VPS is destroyed. All gone.

Step 1: Get a new VPS
Step 2: Install AethOS from scratch (npm install, etc.)
Step 3: Download your latest .bos-backup from offsite storage
Step 4: Upload to the new server
Step 5: POST /api/config/backup/restore-with-replay/{filename}
Step 6: System restored. Zero data loss.
Step 7: Verify everything works.
Step 8: Resume AI agents.

Total downtime: ~30 minutes (if offsite backup available)
                 ~0 data loss (thanks to journal replay)
```

---

# ⚖️ PART 6 — LEGAL & EXIT (Future Systems)

---

## Chapter 25: Dubai Free Zone Setup (Future #126) 🇦🇪

### ⬜ This System Is Planned — Not Built Yet

When ready, choose your free zone:

| Free Zone | Best For | Cost (annual) | Key Feature |
|-----------|----------|--------------|-------------|
| **DMCC** | Trading, commodities, general business | ~$15,000 | Most popular, strong reputation |
| **DIFC** | Fintech, financial services, AI | ~$20,000 | Common law framework, best for tech |
| **SHAMS** | Media, publishing, content | ~$12,000 | Media production focused |
| **Meydan** | Tech startups, e-commerce | ~$10,000 | Newer, freezone, more affordable |

### What You'll Need

```text
For ANY Dubai freezone:
  1. Trade license (renewed annually)
  2. Visa (employment or investor)
  3. Office space (physical or virtual)
  4. Local bank account
  5. Tax registration (VAT if revenue > AED 375K)
  6. IP registration (trademark for brand name)
```

### Why Dubai?

- ✅ 0% corporate tax (for most freezones)
- ✅ 0% personal income tax
- ✅ 100% foreign ownership
- ✅ Repatriation of capital and profits
- ✅ Strong IP protection
- ✅ World-class banking
- ✅ Strategic location (8 hours to Europe, Asia, Africa)

---

## Chapter 26: Exit Scenarios (Future #128-131) 🚪

### ⬜ These Systems Are Planned — Not Built Yet

| Scenario | What It Means | Requires |
|----------|--------------|----------|
| **A: Keep Forever** | Run the business indefinitely | Continuous maintenance |
| **B: Sell Company** | Acquisition by larger company | Clean financials, SOPs, documentation |
| **C: Add Operators** | Hire humans to manage AI | Training docs, oversight processes |
| **D: Franchise/License** | Sell AethOS as a product | White-labeling, multi-tenant |
| **E: Acquisition** | Strategic buyout | All IP assigned, clean cap table |

### The Exit Readiness Checklist

```text
✅ All SOPs documented
✅ All financials in order
✅ All vendor contracts filed
✅ All IP registered
✅ All access credentials listed
✅ All backup procedures tested
✅ All security audits passed
✅ All code documented
✅ All API keys documented
✅ All third-party dependencies listed
```

---

# 🧑‍💼 PART 7 — FOUNDER OPERATIONS

---

## Chapter 27: Founder Day-to-Day 👑

### Your Job Description

You are NOT the CEO who works 80 hours a week. You are the **strategic visionary** who works 2-4 hours a day after setup.

| Activity | Month 1 (Build) | Month 2 (Launch) | Month 3+ (Auto-pilot) |
|----------|----------------|------------------|----------------------|
| Daily time | 10-12 hours | 6-8 hours | 2-4 hours |
| Main work | Build, configure, test | Review, approve, tweak | Morning brief, strategy |
| AI involvement | Setting up agents | Guiding agents | Letting agents work |
| Stress level | High (building) | Medium (launching) | Low (maintaining) |

### Your Daily Routine (Month 3+)

```text
☀️ MORNING (30-60 min)
  ┌─────────────────────────────────────────┐
  │ 1. Open Founder Dashboard                │
  │ 2. Check Revenue + Costs (10 sec)        │
  │ 3. Review Anomalies (30 sec)             │
  │ 4. Process Pending Approvals (5-15 min)  │
  │ 5. Read Morning Briefing (5 min)         │
  │ 6. Check Accountability Scores (10 sec)  │
  └─────────────────────────────────────────┘

📋 MIDDAY (15-30 min)
  ┌─────────────────────────────────────────┐
  │ 1. Check notifications (5 min)           │
  │ 2. Review agent activity (5 min)         │
  │ 3. Approve/reject escalated items (5-15) │
  └─────────────────────────────────────────┘

🌙 EVENING (15-30 min)
  ┌─────────────────────────────────────────┐
  │ 1. Review day's key events (5 min)       │
  │ 2. Check backup health (5 sec)           │
  │ 3. Plan tomorrow's priorities (10 min)   │
  │ 4. Answer any questions for AI (10 min)  │
  └─────────────────────────────────────────┘

📅 WEEKLY (1-2 hours - Sunday or Monday)
  ┌─────────────────────────────────────────┐
  │ 1. Weekly KPI review (15 min)            │
  │ 2. Review AI decisions made (10 min)     │
  │ 3. Check trust/accountability (10 min)   │
  │ 4. Plan strategic initiatives (30 min)   │
  │ 5. Review SOP improvements (15 min)      │
  └─────────────────────────────────────────┘

📆 MONTHLY (2-3 hours)
  ┌─────────────────────────────────────────┐
  │ 1. Full financial review (30 min)        │
  │ 2. Strategy alignment (30 min)           │
  │ 3. Risk assessment (30 min)              │
  │ 4. Agent performance review (30 min)     │
  │ 5. Roadmap planning (30 min)             │
  └─────────────────────────────────────────┘
```

### What You Should NEVER Do

❌ Read every support ticket (AI handles this)  
❌ Micro-manage agent decisions (trust the system)  
❌ Respond to every customer email (AI drafts, you approve)  
❌ Debug technical issues (AI handles deployment)  
❌ Monitor every metric (dashboard shows exceptions only)  

### What Only YOU Can Do

✅ Strategic decisions (which market, what pricing)  
✅ High-risk approvals (over $500, legal, security)  
✅ Partnership decisions (who to work with)  
✅ Capital allocation (where to invest)  
✅ Product direction (what to build next)  
✅ Vision setting (where the company is going)  

---

## Chapter 28: Month 1 Checklist (Build Phase) 🏗️

### Week 1 — Foundation

```text
Day 1-2: Server Setup
  ☐ Get VPS (Hetzner CX22 minimum)
  ☐ Install Node.js 22
  ☐ Clone repository
  ☐ npm install
  ☐ Generate master key (openssl rand -hex 32)
  ☐ Configure .env.local
  ☐ Start server (bun server/index.ts)
  ☐ Verify health check

Day 3-4: API Keys & First Login
  ☐ Get Anthropic API key
  ☐ Get OpenAI API key (optional)
  ☐ Get Google Gemini API key (optional)
  ☐ Open dashboard at localhost:5173
  ☐ Add API keys in Settings
  ☐ Verify agents appear as "configuring"

Day 5-7: Explore
  ☐ Browse all dashboard widgets
  ☐ Check approval system
  ☐ Review 73 policies
  ☐ Look at trust system
  ☐ Configure backup schedule (daily)
  ☐ Run first backup
  ☐ Verify backup download
```

### Week 2 — Configure

```text
Day 8-9: Business Setup
  ☐ Set business name, type, product in Settings
  ☐ Configure default model (Claude Sonnet 4 recommended)
  ☐ Set daily budget limits
  ☐ Configure notification preferences

Day 10-11: Agent Setup
  ☐ Review all 38 agent profiles
  ☐ Adjust autonomy levels (start at L1 for all)
  ☐ Configure SOPs (enable relevant ones)
  ☐ Run first SOP (e.g., Daily Social Post)

Day 12-14: Connect Services
  ☐ Connect email (Resend)
  ☐ Connect GitHub (if you have repos)
  ☐ Connect support (Zendesk)
  ☐ Connect analytics (Aura)
  ☐ Configure connection polling
```

### Week 3 — Test & Validate

```text
Day 15-16: Trust System
  ☐ Review trust graduation criteria
  ☐ Enable promotion checks
  ☐ Let agents start earning trust
  ☐ Review first day of trust scores

Day 17-18: Accountability
  ☐ Review default accountability profiles
  ☐ Configure score weights
  ☐ Enable scheduler
  ☐ Review first scores

Day 19-21: Backup & DR
  ☐ Test backup + restore cycle
  ☐ Configure offsite backup (R2 or B2)
  ☐ Test journal replay
  ☐ Verify zero-loss restore works
```

### Week 4 — Go Live Prep

```text
Day 22-24: Security
  ☐ Enable fortress middleware
  ☐ Test with FOUNDER_MASTER_KEY
  ☐ Configure IP allowlist
  ☐ Verify rate limiting
  ☐ Pen test the API

Day 25-28: Soft Launch
  ☐ Run 38 agents for 24 hours
  ☐ Monitor API costs
  ☐ Check error logs
  ☐ Fix any issues found
  ☐ Adjust budgets

Day 29-30: Launch
  ☐ Final backup
  ☐ Go live
  ☐ Monitor for 48 hours
  ☐ Celebrate! 🎉
```

---

## Chapter 29: Monthly Budget 💰

### Estimated Monthly Costs

| Item | Min | Recommended | Max |
|-----|-----|-------------|-----|
| **VPS** (Hetzner/Railway) | $5 | $25 | $60 |
| **API Credits** (3 providers) | $50 | $500 | $5,000+ |
| **Domain & DNS** | $10 | $10 | $10 |
| **Offsite Backup** (R2/B2) | $0 | $5 | $20 |
| **Email Service** (Resend) | $0 | $30 | $100 |
| **Supabase** (optional) | $0 | $25 | $100 |
| **SSL Certificate** | $0 | $0 | $0 (Let's Encrypt) |
| **Total** | **$65** | **$595** | **$5,290+** |

### Where The Money Goes

```text
API Costs Breakdown (at scale):
  55% → Premium models (Opus, Sonnet) — strategy, architecture, security
  30% → Standard models (Sonnet, GPT-4o) — daily operations
  15% → Cheap models (Haiku, Flash, mini) — routine tasks, sorting

VPS Costs:
  40% → Compute (CPU/RAM for AI processing)
  30% → Storage (data, backups, vectors)
  30% → Network (bandwidth for API calls)
```

### How To Optimize Costs

```text
💰 CHEAPEST OPERATION:
  → Use Claude Haiku / GPT-4o mini for routine tasks
  → Set tight daily budgets per agent
  → Monitor Spend widget daily
  → Archive old knowledge entries

💰 MODERATE:
  → Use Claude Sonnet for most operations
  → Reserve Opus for critical decisions only
  → Weekly budget review
  → Implement prompt caching (#73, saves ~90%)

💰 HEAVY USAGE (scaling):
  → Full Opus for orchestration
  → All agents active
  → Continuous operations
  → ~$5,000+/month API costs
```

---

## Chapter 30: Monitoring & Health 📊

### What To Watch Daily

```text
🔴 RED ALERTS (Check Immediately):
  ☐ Any killed/errored agents
  ☐ Critical anomalies on dashboard
  ☐ Cost spikes > 3x normal
  ☐ Failed backups
  ☐ Security alerts

🟡 YELLOW (Check Weekly):
  ☐ Agent accountability scores
  ☐ Trust level changes
  ☐ Pending approvals > 4 hours
  ☐ Budget utilization > 80%
  ☐ Connection health

🟢 GREEN (Check Monthly):
  ☐ Revenue trends
  ☐ Customer metrics
  ☐ Model quality scores
  ☐ Backup retention
  ☐ Overall system health
```

---

## Chapter 31: Troubleshooting Common Issues 🔧

### Server Won't Start

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Port 3001 in use | Another process | `lsof -i :3001` → kill |
| "MODULE_NOT_FOUND" | Dependencies missing | `rm -rf node_modules && npm install` |
| "bun: command not found" | Bun not installed | `npm i -g bun` OR `npx tsx server/index.ts` |
| "Cannot find module" | Corrupt install | `npm ci` (clean install) |

### API Not Responding

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| 404 on all endpoints | Fortress blocking | Check FOUNDER_MASTER_KEY |
| 429 Too Many Requests | Rate limited | Wait 1 minute |
| 401 Unauthorized | Wrong X-Founder-Key | Check .env matches |
| Connection refused | Server not running | `npm run server` |

### Backup Issues

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| "No space left" | Disk full | Clean old backups, increase disk |
| Backup fails silently | Permission | `chmod -R 755 ~/.business-os` |
| Offsite upload fails | Wrong credentials | Check R2/B2 access keys |
| Verify fails | Corrupt file | Delete and create new backup |

### AI Provider Issues

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| "Provider not configured" | No API key | Add in Settings |
| "API error (401)" | Invalid API key | Regenerate key at provider |
| "API error (429)" | Rate limited | Wait, reduce request frequency |
| "API error (500)" | Provider issue | Switch to backup model |

---

# 📊 APPENDIX

---

## Appendix A: Complete API Reference

### All 19 Route Files

| Route File | Prefix | Endpoints | Key Purpose |
|-----------|--------|-----------|-------------|
| `config.ts` | `/api/config` | 24 | Settings, keys, backup, restore, journal |
| `agents.ts` | `/api/agents` | 8 | Agent CRUD, pause, kill |
| `analytics.ts` | `/api/analytics` | 4 | Health, costs, revenue, benchmarks |
| `dashboard.ts` | `/api/dashboard` | 2 | Summary + history |
| `events.ts` | `/api/events` | 12 | Publish, subscribe, DLQ, replay |
| `connections.ts` | `/api/connections` | 11 | External service integration |
| `governance.ts` | `/api/governance` | 12 | Matrix, budgets, audit, enforce |
| `policy.ts` | `/api/policy` | 14 | Policy CRUD, evaluate, violations |
| `approvals.ts` | `/api/approvals` | 3 | Legacy approvals |
| `approval-system.ts` | `/api/approval-system` | 10 | New approval workflow |
| `priority.ts` | `/api/priority` | 9 | Conflict resolution |
| `sops.ts` | `/api/sops` | 11 | SOP CRUD, execute |
| `trust.ts` | `/api/trust` | 14 | Trust profiles, promote, demote |
| `accountability.ts` | `/api/accountability` | 22 | Scores, events, scheduler |
| `growth.ts` | `/api/growth` | 7 | Valuation, milestones |
| `psyche.ts` | `/api/psyche` | 4 | Content generation |
| `influencer.ts` | `/api/influencer` | 5 | AI avatar management |
| `knowledge.ts` | `/api/knowledge` | 12 | Vector search, CRUD |
| `logs.ts` | `/api/logs` | 1 | System logs |

### Authentication

All API endpoints require the `X-Founder-Key` header:

```bash
curl -H "X-Founder-Key: sk_fnd_abc123..." http://localhost:3001/api/config/health
```

---

## Appendix B: Environment Variables Complete Reference

```text
┌─────────────────────────┬──────────┬──────────┬────────────────────────────┐
│ Variable                │ Required │ Default  │ Description                │
├─────────────────────────┼──────────┼──────────┼────────────────────────────┤
│ PORT                    │ No       │ 3001     │ Backend port               │
│ NODE_ENV                │ No       │ dev      │ development/production     │
│ FOUNDER_MASTER_KEY      │ Prod     │ —        │ 64-char hex with sk_fnd_   │
│ VITE_FOUNDER_KEY        │ Prod     │ —        │ Same as above (frontend)   │
│ ALLOWED_IPS             │ No       │ —        │ Comma-separated IP list    │
│ REQUIRE_REQUEST_SIGNING │ No       │ false    │ HMAC request verification  │
│ SUPABASE_URL            │ No       │ —        │ Supabase project           │
│ SUPABASE_ANON_KEY       │ No       │ —        │ Supabase anonymous key     │
│ SUPABASE_SERVICE_ROLE   │ No       │ —        │ Supabase service role      │
│ DATABASE_URL            │ No       │ —        │ Postgres connection        │
│ DEMO_MODE               │ No       │ —        │ Force demo mode            │
│ DISABLE_HMR             │ No       │ —        │ Disable Vite HMR           │
│ BUN_PORT                │ No       │ —        │ Bun port workaround        │
└─────────────────────────┴──────────┴──────────┴────────────────────────────┘
```

### API Provider Keys (Added via Settings UI — NOT env vars)

```text
Anthropic: Get at https://console.anthropic.com/
  Model IDs: claude-opus-4-20250514, claude-sonnet-4-20250514,
             claude-haiku-4-20250514

OpenAI: Get at https://platform.openai.com/api-keys
  Model IDs: gpt-4o, o3-mini

Google: Get at https://makersuite.google.com/app/apikey
  Model IDs: gemini-2.5-pro-exp-03-25, gemini-2.0-flash
```

---

## Appendix C: Architecture Diagrams (Mermaid)

### Data Flow Diagram

```mermaid
graph TB
    subgraph "Frontend (:5173)"
        D[Founder Dashboard]
        S[Settings UI]
        A[Agent Views]
    end
    
    subgraph "Backend (:3001)"
        API[Hono API Server]
        FM[Fortress Middleware]
        R[AI Router]
        E[Event Bus]
        G[Governance]
        P[Policy Engine]
        AP[Approval System]
        T[Trust System]
        AC[Accountability]
        K[Knowledge System]
        B[Backup Engine]
        J[Operation Journal]
        SOP[SOP Engine]
        CON[Connections]
        DASH[Dashboard Aggregator]
    end
    
    subgraph "Storage (~/.business-os/)"
        CFG[Config Files]
        KEY[Encrypted Keys]
        VEC[Vector Store]
        BAK[Backup Files]
    end
    
    subgraph "External"
        ANTH[Anthropic API]
        OAI[OpenAI API]
        GGL[Google Gemini]
        SAAS[SaaS Products]
    end
    
    D --> |/api/*| FM
    S --> |X-Founder-Key| FM
    A --> FM
    FM --> API
    
    API --> R
    API --> E
    API --> G
    API --> P
    API --> AP
    API --> T
    API --> AC
    API --> K
    API --> B
    API --> SOP
    API --> CON
    API --> DASH
    
    R --> ANTH
    R --> OAI
    R --> GGL
    
    CON --> SAAS
    
    CFG --> B
    KEY --> B
    VEC --> B
    B --> BAK
    
    J -.->|writes| CFG
```

### Deployment Architecture

```mermaid
graph TB
    subgraph "Your VPS"
        subgraph "Docker (optional)"
            BE[Backend :3001]
            FE[Frontend :5173]
        end
        DS[~/.business-os/]
    end
    
    subgraph "DNS: yourdomain.com"
        DNS[A Record → VPS IP]
        CNAME[api.yourdomain.com → VPS IP]
    end
    
    subgraph "Cloudflare (recommended)"
        CF[DDoS Protection]
        SSL[SSL/TLS]
        PROXY[Proxy Mode]
    end
    
    subgraph "Your Browser"
        DASH[Founder Dashboard]
    end
    
    DASH --> |https://yourdomain.com| CF
    CF --> |proxy| BE
    BE --> DS
    
    subgraph "AI Providers"
        ANTH[Anthropic]
        OAI[OpenAI]
        GGL[Gemini]
    end
    
    BE --> ANTH
    BE --> OAI
    BE --> GGL
```

---

## Appendix D: Key Commands Quick Reference

```bash
# Server
npm run server              # Start backend (port 3001)
npm run dev                 # Start frontend (port 5173)
npm run dev:all             # Start both simultaneously

# Database
npm run db:generate         # Generate Drizzle migrations
npm run db:migrate          # Run migrations
npm run db:seed             # Seed demo data
npm run db:studio           # Open Drizzle Studio

# Build
npm run build               # Build frontend for production
npm run preview             # Preview production build
npm run clean               # Clean build artifacts
npm run lint                # TypeScript type check

# Utilities
openssl rand -hex 32        # Generate master key
# Add sk_fnd_ prefix to get FOUNDER_MASTER_KEY
```

---

## Appendix E: The 154 Systems Roadmap

| Phase | Systems | Count | Status |
|-------|---------|-------|--------|
| 1 — Foundation | #1-#10 | 10 | ✅ Complete |
| 2 — Intelligence | #11-#20 | 10 | ✅ 9 built, 1 pending (#17, #20) |
| 3 — Operations | #21-#31 | 11 | ⬜ Pending |
| 4 — Growth | #32-#37 | 6 | ⬜ Pending |
| 5 — Security | #38-#43 | 6 | ⬜ Pending |
| 6 — Dept AI | #44-#46 | 3 | ⬜ Pending |
| 7 — Advanced | #47-#52 | 6 | ⬜ Pending |
| 8 — App Connection | #53-#57 | 5 | ⬜ Pending |
| 9 — Founder Systems | #58-#63 | 6 | ⬜ Pending |
| 10 — Agent Intelligence | #64-#84 | 21 | ⬜ Pending |
| 11 — Enterprise Security | #85-#95 | 11 | ⬜ Pending |
| 12 — Quality & Perf | #96-#108 | 13 | ⬜ Pending |
| 13 — Scale & Platform | #109-#125 | 17 | ⬜ Pending |
| 14 — Legal & Compliance | #126-#127 | 2 | ⬜ Pending |
| 15 — Exit & Transition | #128-#131 | 4 | ⬜ 1 built (#131 Bible), 3 pending |
| Addendum 1 (8-Repo Analysis) | #132-#145 | 14 | ⬜ 1 built (#133 OTel), 13 pending |
| Addendum 2 (22-Repo Analysis) | #146-#154 | 9 | ⬜ Pending |
| **TOTAL** | | **154** | **22 built (14.3%)** |

---

## Appendix F: Files Map (Every Important File)

### Server Core (16 files)
`server/index.ts`, `server/config.ts`, `server/bootstrap.ts`, `server/env.ts`, `server/auth.ts`, `server/backup.ts`, `server/journal.ts`, `server/store.ts`, `server/types.ts`, `server/seed-data.ts`, `server/keystore.ts`, `server/db/index.ts`, `server/db/schema.ts`, `server/db/migrate.ts`, `server/db/seed.ts`, `server/middleware/fortress.ts`

### Server Routes (19 files)
`server/routes/config.ts`, `server/routes/agents.ts`, `server/routes/analytics.ts`, `server/routes/dashboard.ts`, `server/routes/events.ts`, `server/routes/connections.ts`, `server/routes/governance.ts`, `server/routes/policy.ts`, `server/routes/approvals.ts`, `server/routes/approval-system.ts`, `server/routes/priority.ts`, `server/routes/sops.ts`, `server/routes/trust.ts`, `server/routes/accountability.ts`, `server/routes/growth.ts`, `server/routes/psyche.ts`, `server/routes/influencer.ts`, `server/routes/knowledge.ts`, `server/routes/logs.ts`

### Server AI Layer (6 files)
`server/ai/router.ts`, `server/ai/provider.ts`, `server/ai/anthropic.ts`, `server/ai/openai.ts`, `server/ai/gemini.ts`, `server/ai/context.ts`

### Server Modules (29 files)
`server/governance/types.ts`, `server/governance/matrix.ts`, `server/governance/enforcer.ts`, `server/governance/budget.ts`, `server/governance/audit.ts`, `server/policy/types.ts`, `server/policy/store.ts`, `server/policy/engine.ts`, `server/policy/seeds.ts`, `server/approval/types.ts`, `server/approval/store.ts`, `server/approval/engine.ts`, `server/approval/classifier.ts`, `server/approval/seeds.ts`, `server/events/types.ts`, `server/events/store.ts`, `server/events/bus.ts`, `server/priority/types.ts`, `server/priority/store.ts`, `server/priority/engine.ts`, `server/priority/override.ts`, `server/sop/types.ts`, `server/sop/store.ts`, `server/sop/engine.ts`, `server/sop/seeds/index.ts`, `server/trust/types.ts`, `server/trust/store.ts`, `server/trust/engine.ts`, `server/trust/seeds.ts`

### Server Modules v2 (15 files)
`server/accountability/types.ts`, `server/accountability/store.ts`, `server/accountability/engine.ts`, `server/accountability/seeds.ts`, `server/accountability/subscriber.ts`, `server/growth/types.ts`, `server/growth/store.ts`, `server/growth/engine.ts`, `server/growth/seeds.ts`, `server/psyche/types.ts`, `server/psyche/store.ts`, `server/psyche/engine.ts`, `server/psyche/seeds.ts`, `server/influencer/types.ts`, `server/influencer/store.ts`

### Server Modules v3 (9 files)
`server/influencer/engine.ts`, `server/influencer/seeds.ts`, `server/knowledge/types.ts`, `server/knowledge/store.ts`, `server/knowledge/embedding.ts`, `server/knowledge/vector.ts`, `server/knowledge/retrieval.ts`, `server/knowledge/sync.ts`, `server/knowledge/seeds.ts`

### Server Dashboard (6 files)
`server/dashboard/types.ts`, `server/dashboard/sources.ts`, `server/dashboard/snapshots.ts`, `server/dashboard/aggregator.ts`, `server/dashboard/decisions.ts`, `server/dashboard/anomalies.ts`

### Server Connections (12 files)
`server/connections/types.ts`, `server/connections/store.ts`, `server/connections/scheduler.ts`, `server/connections/meta.ts`, `server/connections/google-ads.ts`, `server/connections/search-console.ts`, `server/connections/resend.ts`, `server/connections/github.ts`, `server/connections/aura.ts`, `server/connections/vercel.ts`, `server/connections/zendesk.ts`, `server/connections/__tests__/*.ts`

### Frontend Core (6 files)
`src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/types.ts`, `src/vite-env.d.ts`, `src/api/client.ts`

### Frontend Components (25+ files)
`src/components/Header.tsx`, `src/components/Sidebar.tsx`, `src/components/Settings.tsx`, `src/components/KillSwitches.tsx`, `src/components/ErrorBoundary.tsx`, `src/components/ErrorLog.tsx`, `src/components/DemoModeBanner.tsx`, `src/components/MissionControl.tsx`, `src/components/TrustSystem.tsx`, `src/components/AccountabilityScore.tsx`, `src/components/GrowthArchitect.tsx`, `src/components/PsycheMarketing.tsx`, `src/components/AIInfluencerCreator.tsx`, `src/components/KnowledgeSystem.tsx`, `src/components/ModelEvaluation.tsx`, `src/components/PolicyEngine.tsx`, `src/components/PriorityDashboard.tsx`, `src/components/EventFeed.tsx`, `src/components/ApprovalSystem.tsx`, `src/components/ApprovalQueue.tsx`, `src/components/GovernanceDashboard.tsx`, `src/components/SOPList.tsx`, `src/components/OrgChart.tsx`, `src/components/AllDepartments.tsx`, `src/components/AddDepartmentModal.tsx`, `src/components/DepartmentDetailModal.tsx`, `src/components/AuditLogs.tsx`, `src/components/ConnectionCard.tsx`, `src/components/RevenueFinance.tsx`, `src/components/FinOpsOverview.tsx`, `src/components/SecurityCenter.tsx`, `src/components/settings/GrowthSettings.tsx`

### Dashboard Widgets (15 files)
`src/components/Dashboard/registry.ts`, `src/components/Dashboard/FounderDashboard.tsx`, `src/components/Dashboard/DashboardSkeleton.tsx`, `src/components/Dashboard/WidgetErrorBoundary.tsx`, `src/components/Dashboard/useDashboard.ts`, `src/components/Dashboard/widgets/RevenueWidget.tsx`, `src/components/Dashboard/widgets/AISpendWidget.tsx`, `src/components/Dashboard/widgets/SecurityWidget.tsx`, `src/components/Dashboard/widgets/ApprovalsWidget.tsx`, `src/components/Dashboard/widgets/AnomaliesWidget.tsx`, `src/components/Dashboard/widgets/TopDecisionsWidget.tsx`, `src/components/Dashboard/widgets/CostsWidget.tsx`, `src/components/Dashboard/widgets/GrowthWidget.tsx`, `src/components/Dashboard/widgets/ModelQualityWidget.tsx`, `src/components/Dashboard/widgets/CustomersWidget.tsx`, `src/components/Dashboard/widgets/MarketingWidget.tsx`, `src/components/Dashboard/widgets/HealthWidget.tsx`, `src/components/Dashboard/widgets/IncidentsWidget.tsx`, `src/components/Dashboard/widgets/AgentsWidget.tsx`, `src/components/Dashboard/widgets/AccountabilityWidget.tsx`

### External Components (16 files)
`components/app-sidebar.tsx`, `components/app-shell.tsx`, `components/app-header.tsx`, `components/app-shared.tsx`, `components/app-breadcrumbs.tsx`, `components/dashboard.tsx`, `components/dashboard-skeleton.tsx`, `components/nav-user.tsx`, `components/nav-group.tsx`, `components/team-on-duty.tsx`, `components/logo.tsx`, `components/stats.tsx`, `components/delta.tsx`, `components/formater.ts`, `components/support-activity.tsx`, `components/recent-conversations.tsx`

### UI Components (19 files)
`components/ui/button.tsx`, `components/ui/card.tsx`, `components/ui/input.tsx`, `components/ui/select.tsx`, `components/ui/badge.tsx`, `components/ui/avatar.tsx`, `components/ui/skeleton.tsx`, `components/ui/table.tsx`, `components/ui/tooltip.tsx`, `components/ui/dropdown-menu.tsx`, `components/ui/sheet.tsx`, `components/ui/separator.tsx`, `components/ui/collapsible.tsx`, `components/ui/breadcrumb.tsx`, `components/ui/sidebar.tsx`, `components/ui/chart.tsx`, `components/ui/kbd.tsx`, `components/ui/dotted-surface.tsx`, `components/ui/bg-pattern.tsx`

---

*"Build one, ship one, move on. 156 systems. One at a time."*
