# FINAL PRODUCTION SETUP — AethOS Deployment Guide

> **Purpose:** One file that explains EVERYTHING about hosting AethOS in production. No confusion. No missing pieces. Update this file whenever the architecture changes.

---

## TABLE OF CONTENTS

1. [Architecture Overview](#1-architecture-overview)
2. [Prerequisites](#2-prerequisites)
3. [Domain Setup — Cloudflare DNS](#3-domain-setup--cloudflare-dns)
4. [VPS — Agent Server — Railway](#4-vps--agent-server--railway)
5. [Dashboard — Cloudflare Pages](#5-dashboard--cloudflare-pages)
6. [Encryption — How Data Stays Private](#6-encryption--how-data-stays-private)
7. [Environment Variables — All Secrets](#7-environment-variables--all-secrets)
8. [Connecting Frontend to Backend](#8-connecting-frontend-to-backend)
9. [Security — Locking Everything Down](#9-security--locking-everything-down)
10. [Backup Strategy — Disaster Recovery](#10-backup-strategy--disaster-recovery)
11. [Cost Breakdown — Monthly](#11-cost-breakdown--monthly)
12. [Development vs Production Workflow](#12-development-vs-production-workflow)
13. [How to Update — Redeploy](#13-how-to-update--redeploy)
14. [Monitoring — Staying Alive](#14-monitoring--staying-alive)
15. [Troubleshooting — Common Problems](#15-troubleshooting--common-problems)
16. [Quick Start Checklist](#16-quick-start-checklist)

---

## 1. ARCHITECTURE OVERVIEW

```
                         ┌──────────────────────────────────────┐
                         │         YOUR BROWSER                  │
                         │  (Any device, anywhere in the world)  │
                         └──────────────┬───────────────────────┘
                                        │
                                        ▼
                         ┌──────────────────────────────────────┐
                         │     CLOUDFLARE EDGE NETWORK           │
                         │     (Global CDN, DDoS Protection)     │
                         │                                      │
                         │  dashboard.yourbusiness.com           │
                         │       │                               │
                         │       ▼                               │
                         │  ┌─────────────────┐                  │
                         │  │ Cloudflare Pages │  Static files   │
                         │  │ Dashboard UI     │  (HTML/JS/CSS)  │
                         │  └────────┬────────┘                  │
                         │           │                            │
                         │  fetch("/api/...")                     │
                         │           │                            │
                         │           ▼                            │
                         │  api.yourbusiness.com                  │
                         │       │                               │
                         │       ▼                               │
                         │  ┌─────────────────┐                  │
                         │  │ Cloudflare Proxy │  DNS + Proxy    │
                         │  └────────┬────────┘                  │
                         └───────────┼───────────────────────────┘
                                     │
                                     ▼
                         ┌──────────────────────────────────────┐
                         │    VPS (RAILWAY / FLY.IO)             │
                         │    $5-15/month                        │
                         │                                      │
                         │  ┌──────────────────────────────┐    │
                         │  │ ENCRYPTED DATA LAYER          │    │
                         │  │  - All business data stored   │    │
                         │  │    encrypted at rest          │    │
                         │  │  - You hold the ONLY key      │    │
                         │  │  - Even VPS host can't read   │    │
                         │  └──────────────────────────────┘    │
                         │                                      │
                         │  ┌──────────────────────────────┐    │
                         │  │ AGENT RUNTIME                 │    │
                         │  │  - Hono HTTP server (:3001)   │    │
                         │  │  - 38 AI agents               │    │
                         │  │  - Knowledge System (#14)     │    │
                         │  │  - Agent memory & context     │    │
                         │  │  - Scheduler (cron jobs)      │    │
                         │  │  - Tool execution             │    │
                         │  │  - All business logic         │    │
                         │  └──────────┬───────────────────┘    │
                         └─────────────┼────────────────────────┘
                                       │
                         ┌─────────────┼─────────────┐
                         │             │             │
                         ▼             ▼             ▼
               ┌──────────────┐ ┌──────────┐ ┌──────────┐
               │  CLAUDE API  │ │ OPENAI   │ │ YOUR     │
               │  $200/mo     │ │ API      │ │ SAAS     │
               │  Smart tasks │ │ $200/mo  │ │ PRODUCT  │
               │  Code, strat │ │ Fast ops │ │ (separate│
               │  Reasoning   │ │ Embed    │ │  VPS)    │
               └──────────────┘ └──────────┘ └──────────┘
```

### What Each Piece Does

| Component | Host | What It Runs | Cost |
|-----------|------|-------------|------|
| **Cloudflare Pages** | Cloudflare | Dashboard UI (React static files from `src/`) | $0 |
| **Cloudflare DNS** | Cloudflare | Routes traffic, proxies API calls, DDoS protection | $0 |
| **VPS** | Railway/Fly.io | Agent server (`server/` — Hono backend, all agents) | $5-15/mo |
| **Claude API** | Anthropic | Smart reasoning, code generation, complex tasks | ~$200/mo |
| **OpenAI API** | OpenAI | Fast/cheap tasks, embeddings, simple classifications | ~$200/mo |
| **Your SaaS** | Separate VPS | Your actual product | Separate |

### Data Flow

```
1. You open browser -> go to dashboard.yourbusiness.com
2. Cloudflare serves static React app (from Pages)
3. React app calls api.yourbusiness.com/api/agents/status
4. Cloudflare proxies request to VPS (Railway)
5. VPS agent server handles the request
   - Reads encrypted data -> decrypts in memory
   - Calls Claude/OpenAI API if needed
   - Returns response
6. Response travels back: VPS -> Cloudflare -> Your browser
```

### What Data Goes Where

| Piece of Data | Stored Where | Encrypted? |
|--------------|-------------|-----------|
| Customer info, business knowledge, agent memory | VPS (/data/business-os/) | Yes (AES-256-GCM) |
| Current prompt + context sent to API | Transient (in memory, then sent) | In transit (HTTPS) |
| API responses | Returned to VPS, stored encrypted | Yes |
| Dashboard UI code | Cloudflare Pages | Static files (no data) |
| Your login session | Cloudflare Access | Yes (OAuth + 2FA) |

---

## 2. PREREQUISITES

Before starting, you need these accounts:

| Service | What For | Cost |
|---------|----------|------|
| **Cloudflare** | DNS + Pages + Access (login) | Free |
| **Railway** | VPS (runs the agent server) | Free tier, then $5+/mo |
| **Anthropic** | Claude API key | Pay-as-you-go |
| **OpenAI** | OpenAI API key | Pay-as-you-go |
| **GitHub** | Host code, deploy from | Free |
| **Domain name** | Your business domain | ~$10/year |

---

## 3. DOMAIN SETUP — CLOUDFLARE DNS

You need one domain. Example: `yourbusiness.com`

### Step-by-Step

```
Step 1: Buy a domain (or use one you own).
        Example: yourbusiness.com

Step 2: Go to Cloudflare -> Add Site -> Enter yourbusiness.com.

Step 3: Cloudflare gives you 2 nameservers.
        Go to your domain registrar -> Replace existing nameservers
        with Cloudflare's. Wait 5-30 minutes for propagation.

Step 4: In Cloudflare DNS -> Add these records:

  ┌──────────┬──────┬──────────────────────────────┬──────┐
  │ Type     │ Name │ Content                      │ Proxy│
  ├──────────┼──────┼──────────────────────────────┼──────┤
  │ CNAME    │ @    │ your-project.pages.dev        │ YES  │
  │ CNAME    │ api  │ your-app.railway.app          │ YES  │
  └──────────┴──────┴──────────────────────────────┴──────┘

  - @ (root)   -> dashboard.yourbusiness.com -> Cloudflare Pages
  - api        -> api.yourbusiness.com        -> Railway (VPS)

Step 5: Enable proxy (orange cloud) on both records.
        This gives you: DDoS protection, HTTPS, caching.
```

### What You Get

```
dashboard.yourbusiness.com  ->  Cloudflare Pages  ->  Dashboard UI
api.yourbusiness.com        ->  Cloudflare Proxy  ->  Railway VPS  ->  Agent Server
```

---

## 4. VPS — AGENT SERVER — RAILWAY

### What It Is

A rented computer running 24/7 in the cloud. This runs:
- The backend server (`server/index.ts`)
- All 38 AI agents
- Encrypted business data
- Knowledge system, memory, scheduler

### Recommended Specs

| Plan | RAM | CPU | Cost/mo | Can Run |
|------|-----|-----|---------|---------|
| **Starter** | 512MB-1GB | 1 vCPU | $5 | Backend only, no local AI |
| **Recommended** | 2-4GB | 2 vCPU | $10-15 | Backend + headroom |
| **Heavy** | 8GB+ | 4 vCPU | $25+ | Heavy agent workloads |

**Start with the $10-15 plan.** 2-4GB RAM is comfortable for the agent runtime.

### Deployment Steps

```bash
# On your local machine:

# 1. Push code to GitHub
git add .
git commit -m "Ready for production"
git push origin main

# 2. Go to railway.app -> New Project
# 3. Click "Deploy from GitHub repo"
# 4. Select your AethOS repo
# 5. Railway auto-detects Node.js

# 6. Configure:
#    Build Command: (leave empty)
#    Start Command: npm run server

# 7. Set all Environment Variables (see Section 7)
# 8. Click "Deploy"

# 9. Railway gives you a URL:
#    https://business-os-production.up.railway.app
#    Test it: https://business-os-production.up.railway.app/api/health
```

### What Railway Does Automatically

- Keeps the server running 24/7
- Auto-restarts if it crashes
- Provides HTTPS automatically
- Scales vertically (you can upgrade plan anytime)
- Built-in logging (view logs in Railway dashboard)
- Private networking (VPS-to-VPS if needed)

### Verifying It Works

```bash
# After deploy completes, test:
curl https://your-railway-url.up.railway.app/api/health
# Expected response: { "status": "ok", "agents": 38, "uptime": "..." }

# Check logs in Railway dashboard for errors
```

---

## 5. DASHBOARD — CLOUDFLARE PAGES

### What It Is

The static React frontend (what you see in the browser). No server, no database, just HTML/JS/CSS files.

### Deployment Steps

```bash
# On your local machine:

# 1. Set the API URL (used by frontend to call backend)
#    Create .env.production in project root:
VITE_API_URL=https://api.yourbusiness.com

# 2. Build the frontend
npm run build
# This creates the dist/ folder with all static files

# 3. Go to cloudflare.com -> Pages -> Create
# 4. Choose "Upload assets" (for first time) or
#    "Connect to GitHub" (for auto-deploy on every push)

# Method A: Manual Upload (fast, for testing)
#   - Upload the entire dist/ folder
#   - Cloudflare serves it immediately

# Method B: GitHub Connection (auto-deploy on every push)
#   - Connect your GitHub repo
#   - Build command: npm run build
#   - Output directory: dist/
#   - Every git push -> Cloudflare auto-builds + deploys

# 5. Set custom domain:
#    Cloudflare Pages -> your project -> Custom domains
#    Add: dashboard.yourbusiness.com

# 6. Verify: Open https://dashboard.yourbusiness.com
#    You should see the AethOS login/dashboard
```

### Cloudflare Access (Login Protection)

```bash
# 1. Go to Cloudflare -> Zero Trust -> Access -> Applications
# 2. Add Application: dashboard.yourbusiness.com
# 3. Policy: Allow only YOUR email (e.g., you@gmail.com)
# 4. Authentication: Google/Microsoft OAuth
# 5. Enable 2FA
# ----------------------------------------
# Result: Anyone who visits dashboard.yourbusiness.com
# must log in with YOUR email + 2FA.
# Even if someone finds the URL, they can't get in.
```

---

## 6. ENCRYPTION — HOW DATA STAYS PRIVATE

### What Gets Encrypted

Every business file stored on the VPS (`/data/business-os/`) is encrypted using **AES-256-GCM**:

```
/data/business-os/
  ├── knowledge/
  │   ├── doc_1.json.enc        <- Encrypted
  │   ├── doc_2.json.enc        <- Encrypted
  │   └── vector_index.json     (not encrypted - just numbers)
  ├── agents/
  │   ├── agent_state.json.enc  <- Encrypted
  │   └── memory.json.enc       <- Encrypted
  └── config/
      └── settings.json.enc     <- Encrypted

Even Railway (VPS host) can't read these files - they're
encrypted with YOUR key.
```

### The Encryption Key

```
What it is:  A random 32-character string YOU create.

Where to store it:

  PRIMARY:
    Password manager (Bitwarden/1Password)
    - Safe, encrypted, accessible anywhere

  BACKUP:
    Written on paper, stored in a safe
    (If you lose this key, DATA IS GONE FOREVER)

  VPS ENV VAR:
    Stored as ENCRYPTION_KEY env variable on Railway.
    Used by server to decrypt.
    Even Railway employees can't read env vars.

CRITICAL: If you lose the encryption key:
   - All business data is PERMANENTLY GONE
   - No recovery possible
   - This is by design (so no one else can read it)
```

### How Encryption Works During Agent Operation

```
1. Agent needs customer data

2. Server reads encrypted file from disk

3. Server decrypts using ENCRYPTION_KEY (in memory only)

4. Agent reasons using decrypted data

5. If needed -> send relevant context to Claude/OpenAI API

6. Response comes back -> server encrypts it -> saves to disk

7. Original decrypted data is garbage-collected from memory

Done. Data is only decrypted in memory, briefly, when needed.
```

---

## 7. ENVIRONMENT VARIABLES — ALL SECRETS

### Where to Set Them

**Railway Dashboard** -> Your project -> Variables tab. Set ALL of these:

### Required Variables

```env
# --- AI API KEYS ---
CLAUDE_API_KEY=sk-ant-xxxxxxxxxxxx       # From console.anthropic.com
OPENAI_API_KEY=sk-xxxxxxxxxxxx           # From platform.openai.com

# --- ENCRYPTION ---
ENCRYPTION_KEY=your-32-char-hex-key      # Generate: openssl rand -hex 16

# --- SERVER CONFIG ---
PORT=3001                                # Internal port
NODE_ENV=production
DATABASE_PATH=/data/business-os          # Where encrypted data lives

# --- YOUR SAAS CONNECTION ---
SAAS_API_KEY=your-saas-api-key           # API key for your product
SAAS_API_URL=https://api.your-saas.com   # URL of your product
```

### Optional Variables

```env
# --- MODEL ROUTING (defaults) ---
DEFAULT_CHEAP_MODEL=claude-haiku-4-5      # For 80% of tasks
DEFAULT_SMART_MODEL=claude-sonnet-4-5     # For 15% of tasks
DEFAULT_EXPERT_MODEL=claude-opus-4-5      # For 5% of tasks

# --- SCHEDULER ---
SCHEDULER_TZ=Asia/Dubai                   # Your timezone

# --- LOGGING ---
LOG_LEVEL=info                            # debug | info | warn | error
```

### NEVER Commit These to Git

These files must stay in `.gitignore`:

```gitignore
.env
.env.local
.env.production
*.enc
```

---

## 8. CONNECTING FRONTEND TO BACKEND

### How the Dashboard Calls the API

```
Browser (user)
  |
  v
dashboard.yourbusiness.com (Cloudflare Pages)
  |
  | fetch("https://api.yourbusiness.com/api/agents/list")
  |
  v
api.yourbusiness.com (Cloudflare Proxy)
  |
  v
VPS (Railway) -> Agent Server -> Response
```

### Configuration

**Step 1:** In Cloudflare Pages -> Settings -> Environment Variables:

```env
VITE_API_URL=https://api.yourbusiness.com
```

**Step 2:** During `npm run build`, Vite replaces `VITE_API_URL` with the actual URL.

**Step 3:** Every API call in the frontend goes to `VITE_API_URL/api/...`

### CORS Configuration (VPS Side)

In `server/index.ts`, the backend must allow requests from the dashboard:

```typescript
app.use('*', cors({
  origin: [
    'https://dashboard.yourbusiness.com',
    'http://localhost:5173'  // For development
  ],
  credentials: true,
}))
```

---

## 9. SECURITY — LOCKING EVERYTHING DOWN

### Layer 1: Cloudflare Security

| Feature | What It Does | Setup |
|---------|-------------|-------|
| **DDoS Protection** | Blocks attacks before they hit your VPS | Auto-enabled (orange cloud) |
| **WAF** | Blocks SQL injection, XSS, etc. | Security -> WAF -> Managed Rules ON |
| **HTTPS / SSL** | Encrypts all traffic | Auto-enabled (Full strict) |
| **Cloudflare Access** | Only you can log into dashboard | Zero Trust -> Access -> Application |
| **Rate Limiting** | Prevents brute force attacks | Security -> Rate Limit |
| **Bot Fight Mode** | Blocks bots scraping your dashboard | Security -> Bots |

### Layer 2: VPS Security

| Feature | What It Does | How |
|---------|-------------|-----|
| **Environment variables** | Secrets never in code | Set in Railway dashboard |
| **Encrypted storage** | Even VPS host can't read data | AES-256-GCM encryption |
| **Auto-restart** | Recovers from crashes | Railway built-in |
| **Private networking** | VPS-to-VPS traffic secure | Railway private network |

### Layer 3: API Provider Security

| Provider | Training Policy | Data Retention |
|----------|----------------|----------------|
| **Anthropic (Claude)** | NOT trained on API data | Not stored after response |
| **OpenAI** | NOT trained on API data | 30 days retention (opt-out) |

### Spending Limits (Critical!)

Set these to prevent runaway costs:

```
Anthropic Dashboard:
  -> Billing -> Usage limits
  -> Soft limit: $50/month (email alert)
  -> Hard limit: $200/month (stops API access)

OpenAI Dashboard:
  -> Settings -> Usage limits
  -> Monthly budget: $200/month (hard cap)
  -> Usage alerts at $50, $100, $150
```

---

## 10. BACKUP STRATEGY — DISASTER RECOVERY

### What to Back Up

| What | Why | How Often |
|------|-----|-----------|
| **Encrypted data** (/data/business-os/) | ALL business data | Daily (automated) |
| **Environment variables** | Secrets needed to restore | On change (manual) |
| **Encryption key** | Without it, backups are useless | Store in password manager |

### Automated Daily Backups (to Cloudflare R2)

Cloudflare R2 is S3-compatible storage with **$0 egress fees**.

```bash
# backup.sh — runs every day at 3am on VPS

# 1. Tar + encrypt the entire data directory
tar -czf /tmp/business-os-backup.tar.gz /data/business-os/

# 2. Upload to Cloudflare R2 (free storage)
aws s3 cp /tmp/business-os-backup.tar.gz \
  s3://your-bucket/backups/business-os-$(date +%Y-%m-%d).tar.gz \
  --endpoint-url https://account.r2.cloudflarestorage.com

# 3. Keep last 30 days, delete older
```

### Manual Backup (Before Major Updates)

```bash
# SSH into Railway (or use Railway dashboard -> Shell)
tar -czf /tmp/pre-update-backup.tar.gz /data/business-os/
# Download via Railway dashboard
```

### Recovery Process (If VPS Dies)

```bash
Step 1: Deploy a new Railway instance (same steps as Section 4)
Step 2: Set ALL environment variables (Section 7)
Step 3: Download latest backup from Cloudflare R2
Step 4: Extract to /data/business-os/
Step 5: Server starts, reads encrypted files, business as usual
```

**Total downtime:** ~15-30 minutes.

---

## 11. COST BREAKDOWN — MONTHLY

| Service | Purpose | Cost | Notes |
|---------|---------|------|-------|
| **Cloudflare** | DNS, Pages, Access, DDoS | **$0** | Free plan covers everything |
| **Railway (VPS)** | Agent server runtime | **$5-15** | Start at $5, upgrade if needed |
| **Claude API** | Smart AI reasoning | **~$200** | Varies by usage, set hard cap |
| **OpenAI API** | Fast AI, embeddings | **~$200** | Varies by usage, set hard cap |
| **Cloudflare R2** | Encrypted backups | **$0** | 10GB free storage |
| **Domain name** | yourbusiness.com | **~$0.84** | ~$10/year |
| **GitHub** | Code hosting | **$0** | Free plan |
| | | | |
| **TOTAL** | | **~$406-416/mo** | |

### What $400/mo Gets You

```
$200 Claude API =    ~6M tokens (mixed Sonnet/Opus)
$200 OpenAI API =   ~50M tokens (GPT-4o-mini mostly)
                    + Embeddings (100K documents)

Enough for:
  - ~3,000 agent conversations/day
  - 38 agents running daily
  - Knowledge search + RAG
  - Content generation
  - Code + debugging tasks
```

---

## 12. DEVELOPMENT vs PRODUCTION WORKFLOW

### Development (Your Windows Laptop)

```bash
# Terminal 1: Start the backend
npm run server
# -> Runs server/index.ts on localhost:3001

# Terminal 2: Start the frontend
npm run dev
# -> Runs Vite on localhost:5173
# -> Auto-proxies /api -> localhost:3001

# Open: http://localhost:5173
# Data stored: ~/.business-os/ (on your WSL)
```

### Production (Deployed to Cloud)

```bash
# Step 1: Build frontend
npm run build
# -> Produces dist/

# Step 2: Deploy backend
git push origin main
# -> Railway auto-deploys server/

# Step 3: Deploy frontend
# Cloudflare Pages auto-deploys dist/
# (if GitHub connected) OR manually upload dist/

# Open: https://dashboard.yourbusiness.com
# Data stored: /data/business-os/ (on VPS, encrypted)
```

### Workflow Comparison

| Aspect | Development | Production |
|--------|-------------|------------|
| **Dashboard** | localhost:5173 | dashboard.yourbusiness.com |
| **Backend** | localhost:3001 | api.yourbusiness.com (VPS) |
| **Data location** | ~/.business-os/ (WSL) | /data/business-os/ (VPS) |
| **Encryption** | Optional (dev mode) | Always on (production) |
| **AI APIs** | Same (Claude + OpenAI) | Same (Claude + OpenAI) |
| **Uptime** | Only when laptop is on | 24/7 |
| **Access** | Local only | Anywhere (with login) |

---

## 13. HOW TO UPDATE — REDEPLOY

### Update the Backend

```bash
# 1. Make code changes to server/
# 2. Test locally: npm run server
# 3. Commit + push to GitHub
git add .
git commit -m "Updated agent logic"
git push origin main

# 4. Railway auto-deploys
# 5. Zero downtime - Railway starts new instance
#    before stopping the old one
```

### Update the Frontend

```bash
# Method A: Auto (GitHub connected)
# 1. Make changes to src/
# 2. git push -> Cloudflare auto-builds + deploys

# Method B: Manual
# 1. npm run build
# 2. Cloudflare Pages -> Upload dist/
```

### Update Environment Variables

```bash
# 1. Go to Railway dashboard -> Variables
# 2. Edit the variable
# 3. Railway auto-restarts the server with new values
#    (No code change needed)
```

---

## 14. MONITORING — STAYING ALIVE

### What to Watch

| Metric | Where to Check | Alert If |
|--------|---------------|----------|
| **VPS uptime** | Railway dashboard | Down > 1 minute |
| **API costs** | Anthropic + OpenAI dashboards | > 80% of monthly budget |
| **Server errors** | Railway logs | 5xx errors increasing |
| **Disk space** | Railway dashboard | > 80% full |
| **Agent failures** | AethOS dashboard | Agent stuck for 1 hour |

### Health Check Endpoint

The VPS should have a health endpoint that Railway monitoring can ping every 5 minutes:

```
GET https://api.yourbusiness.com/api/health

Response:
{
  "status": "ok",
  "uptime": 3600,
  "agents_active": 12,
  "disk_usage": "45%",
  "api_calls_today": 2341
}
```

---

## 15. TROUBLESHOOTING — COMMON PROBLEMS

| Problem | Cause | Fix |
|---------|-------|-----|
| **Dashboard loads but shows no data** | Frontend can't reach backend | Check VITE_API_URL. Check Railway is running. Check CORS config. |
| **API calls failing with 502** | VPS down or overloaded | Go to Railway dashboard -> check logs -> restart |
| **Agents not responding** | API key invalid or expired | Check CLAUDE_API_KEY and OPENAI_API_KEY in Railway env vars |
| **"Decryption failed" error** | Encryption key mismatch | ENCRYPTION_KEY changed. Restore original key. |
| **Slow dashboard** | VPS too small | Upgrade Railway plan (more RAM/CPU) |
| **Backup failed** | R2 bucket not configured | Check R2 credentials and bucket name |
| **Can't log into dashboard** | Cloudflare Access issue | Check Zero Trust -> Access -> Application policy |
| **API costs higher than expected** | Agent loop or wrong model routing | Check which agents use Opus. Add per-agent budget limits. |

---

## 16. QUICK START CHECKLIST

Use this when deploying for the first time:

- [ ] Domain added to Cloudflare, nameservers updated
- [ ] DNS records created: @ -> Cloudflare Pages, api -> Railway
- [ ] Railway project created from GitHub repo
- [ ] All environment variables set in Railway
- [ ] Encryption key generated and saved in password manager
- [ ] Frontend built (npm run build)
- [ ] Cloudflare Pages created with dist/ folder
- [ ] Cloudflare Access set up (only your email can log in)
- [ ] API spending limits set in Anthropic + OpenAI dashboards
- [ ] Test: curl https://api.yourbusiness.com/api/health -> OK
- [ ] Test: Open https://dashboard.yourbusiness.com -> Log in -> See dashboard
- [ ] Backup schedule configured (daily encrypted to R2)
- [ ] .env.production created locally (for future builds)

---

> **Last Updated:** July 2026
> **Next Review:** When architecture changes (new VPS provider, new services, etc.)
