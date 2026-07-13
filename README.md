# 🏢 AethOS — Self-Sovereign AI Operating System

> **Your business runs on code. Your AI runs on your terms.**

A self-hosted, self-sovereign AI operating system for solo founders. Full data sovereignty. Zero vendor lock-in. Fortress-grade security.

---

## 🎯 What Is This?

**AethOS** is a dashboard + API that lets you run AI agents for every department of your company — Support, Engineering, Marketing, Sales, Finance — with **complete control**:

| Feature | AethOS |
|---------|-------------|
| **Data Sovereignty** | All data lives in `~/.business-os/` on YOUR machine/server |
| **AI Provider Freedom** | Switch Anthropic ↔ OpenAI ↔ Gemini in Settings — no code changes |
| **Encrypted Keys** | AES-256-GCM encrypted keystore — API keys never in env vars |
| **Fortress Security** | Single master key + rate limiting + IP allowlist + optional HMAC signing |
| **Multi-Org** | Run multiple businesses from one install |
| **Self-Sovereign** | Works offline. Supabase optional. No cloud required. |

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Generate Your Fortress Master Key
```bash
openssl rand -hex 32
# Copy the 64-char output, prefix with: sk_fnd_
# Example: sk_fnd_a1b2c3d4e5f6...
```

### 3. Configure Environment
```bash
cp .env.example .env.local
# Edit .env.local with your key:
# FOUNDER_MASTER_KEY=sk_fnd_your_64_char_key_here
# VITE_FOUNDER_KEY=sk_fnd_your_64_char_key_here
```

### 4. Run Development
```bash
# Terminal 1: Backend (port 3001)
npm run server

# Terminal 2: Frontend (port 5173)
npm run dev
```

Open `http://localhost:5173` — you're live. 🎉

---

## 🔐 Fortress Mode (Production Security)

**Required for any public deployment (Vercel, Cloudflare, VPS, etc.)**

| Env Var | Required? | Description |
|---------|-----------|-------------|
| `FOUNDER_MASTER_KEY` | ✅ **YES** | 64-char key for API authentication |
| `VITE_FOUNDER_KEY` | ✅ **YES** | Same key, for frontend to send with requests |
| `ALLOWED_IPS` | Optional | Comma-separated IPs allowed (home, office, VPS) |
| `REQUIRE_REQUEST_SIGNING` | Optional | `true` to enable HMAC-SHA256 request signing |

### How It Works

```
REQUEST → [Master Key Check] → [Rate Limit: 30/min] → [IP Allowlist] → [HMAC Verify] → YOUR API
              │                    │                   │                  │
              ▼                    ▼                   ▼                  ▼
         404 if missing       404 if exceeded      404 if not listed   404 if invalid
         (hides existence)    (auto-ban 1hr)       (hides existence)   (hides existence)
```

**Attackers see:** `404 Not Found` — your API appears not to exist.

---

## 🌐 Deploy Anywhere

### Vercel (Recommended for Frontend)
```bash
# 1. Push to GitHub
# 2. Import in Vercel
# 3. Add env vars: FOUNDER_MASTER_KEY, VITE_FOUNDER_KEY
# 4. Deploy
```

### Cloudflare Workers (Fastest, Cheapest)
```bash
npm i @hono/cloudflare-workers
# Create wrangler.toml with FOUNDER_MASTER_KEY secret
npx wrangler deploy
```

### VPS / Railway / Render / Fly.io
```bash
# Build
npm run build

# Run (Node.js 20+)
npm run server
# Or with PM2
pm2 start dist/server.js --name business-os
```

### Docker
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "run", "server"]
```

---

## ⚙️ Configuration

All settings managed in **Settings page** (`/settings`) — no code edits needed:

| Section | What You Control |
|---------|------------------|
| **AI Provider Keys** | Anthropic, OpenAI, Google — encrypted at rest |
| **Default Model** | Which model agents use by default |
| **Daily Budget** | Hard spending cap per agent |
| **Autonomy Level** | 1-10: how much agents can do without approval |
| **Business Info** | Name, type, product — injected into every AI prompt |
| **Notifications** | Approvals, errors, security alerts |
| **Storage Backend** | Memory / SQLite / Supabase |
| **Backup** | Manual + scheduled encrypted backups |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      BUSINESS OS                            │
├─────────────────────────────────────────────────────────────┤
│  FRONTEND (React 19 + Vite + Tailwind 4)                    │
│  ├── Mission Control    ├── Approvals       ├── Analytics   │
│  ├── All Departments    ├── Kill Switches   ├── FinOps      │
│  ├── Security Center    ├── Audit Logs      ├── Settings    │
│  └── Model Evaluation   └── Error Logs      └── Org Mgmt    │
├─────────────────────────────────────────────────────────────┤
│  API (Hono + TypeScript)                                    │
│  ├── /api/agents       ├── /api/approvals                   │
│  ├── /api/logs         ├── /api/analytics                   │
│  ├── /api/organizations ├── /api/config                     │
│  └── Fortress Middleware (all /api/*)                       │
├─────────────────────────────────────────────────────────────┤
│  LOCAL DATA (~/.business-os/)                               │
│  ├── config/          ├── keys/ (AES-256-GCM)               │
│  ├── data/            ├── vectors/ (future RAG)             │
│  ├── logs/            └── backups/ (encrypted)              │
├─────────────────────────────────────────────────────────────┤
│  AI PROVIDERS (Pluggable)                                   │
│  ├── Anthropic (Claude 4 Opus/Sonnet/Haiku)                 │
│  ├── OpenAI (GPT-4o, o3-mini)                               │
│  └── Google (Gemini 2.5 Pro, 2.0 Flash)                     │
└─────────────────────────────────────────────────────────────┘
```

---

## 📦 Project Structure

```
├── src/
│   ├── components/          # 16 React components
│   ├── api/client.ts        # Typed API client (auto-sends founder key)
│   ├── context/OrgContext.tsx
│   └── types.ts             # Frontend types
├── server/
│   ├── index.ts             # Hono app + Fortress middleware
│   ├── middleware/fortress.ts   # Master key + rate limit + IP allowlist
│   ├── routes/              # 6 route modules
│   ├── ai/                  # Provider adapters (Anthropic, OpenAI, Gemini)
│   ├── keystore.ts          # AES-256-GCM encrypted key vault
│   ├── config.ts            # Local file config (~/.business-os/)
│   ├── store.ts             # In-memory + Supabase dual-mode
│   └── db/                  # Drizzle ORM + Supabase
├── .env.example             # Template with all options
├── docs/deployment/DEPLOY_VERCEL_FORTRESS.md # Detailed Vercel deploy guide
└── package.json
```

---

## 🛠️ Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Frontend dev server (port 5173) |
| `npm run server` | Backend API server (port 3001) |
| `npm run dev:all` | Both frontend + backend concurrently |
| `npm run build` | Production build (frontend) |
| `npm run lint` | TypeScript type check |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Run migrations |
| `npm run db:seed` | Seed demo data |

---

## 🔑 Key Management

**Never put API keys in `.env` or code.**

1. Open **Settings → AI Provider Keys**
2. Paste your Anthropic / OpenAI / Google keys
3. Keys encrypted with AES-256-GCM in `~/.business-os/keys/keystore.json`
4. Master key derived from `FOUNDER_MASTER_KEY` env var
5. Switch providers instantly in **Settings → Default Agent Config**

---

## 📖 Learn More

- **Fortress Deployment Guide:** [`docs/deployment/DEPLOY_VERCEL_FORTRESS.md`](docs/deployment/DEPLOY_VERCEL_FORTRESS.md)
- **Architecture Decisions:** [`memory/PROJECT_MEMORY.md`](memory/PROJECT_MEMORY.md)
- **Build Progress:** [`.opencode/BUILD_STATUS.md`](.opencode/BUILD_STATUS.md)

---

## 🤝 Contributing

This is a solo-founder tool. PRs welcome for:
- Bug fixes
- New AI provider adapters
- Department agent templates
- UI/UX improvements

---

## ⚖️ License

MIT — Use freely for your business.

---

**Built for founders who want AI power without vendor chains.** 🛡️