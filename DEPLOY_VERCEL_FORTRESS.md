# 🔐 Vercel Fortress Mode Deployment Guide

> **Zero-trust security for your Business OS. One key. One command. Fortress-grade protection.**

---

## 🎯 What This Gives You

| Protection | How It Works |
|------------|--------------|
| **Invisible API** | Returns `404 Not Found` for everyone without the key — scanners see nothing |
| **Single Master Key** | 64-char cryptographic key — no passwords, no OAuth, no SSO complexity |
| **Rate Limiting** | 30 req/min per IP → auto-ban 1 hour on abuse |
| **IP Allowlist** (optional) | Only your home/office/VPS IPs allowed |
| **Request Signing** (optional) | HMAC-SHA256 + timestamp — prevents replay attacks |
| **Zero Config Daily** | Frontend auto-sends key — you just use the app |

---

## 🚀 Quick Deploy (5 Minutes)

### 1. Generate Master Key
```bash
openssl rand -hex 32
# Output example: a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef
```

### 2. Create Key with Prefix
```bash
# Add sk_fnd_ prefix (helps identify in logs)
echo "sk_fnd_a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef"
# Copy this full string — this is your FOUNDER_MASTER_KEY
```

### 3. Add to Vercel (Backend)
1. Go to **Vercel Dashboard → Your Project → Settings → Environment Variables**
2. Click **Add New**
3. **Name:** `FOUNDER_MASTER_KEY`
4. **Value:** Paste the full key from step 2
5. **Environments:** Check all (Production, Preview, Development)
6. Click **Save**

### 4. Add to Vercel (Frontend)
1. Click **Add New** again
2. **Name:** `VITE_FOUNDER_KEY`
3. **Value:** Paste the **SAME** full key
4. **Environments:** Check all
4. Click **Save**

### 5. Deploy
```bash
git push origin main
# Vercel builds automatically — your fortress is live in ~60 seconds
```

---

## 💻 Local Development

### Create `.env.local` (never commit this!)
```bash
# Server (API)
FOUNDER_MASTER_KEY=sk_fnd_a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef

# Frontend (Vite) - SAME KEY
VITE_FOUNDER_KEY=sk_fnd_a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef
```

### Start Dev Servers
```bash
# Terminal 1: Backend
npm run server

# Terminal 2: Frontend
npm run dev
```

Open `http://localhost:5173` — works instantly with fortress protection.

---

## 🔧 Optional: Advanced Hardening

### IP Allowlist (Restrict to Your IPs Only)
```bash
# Vercel → Environment Variables
# Name: ALLOWED_IPS
# Value: 203.0.113.45,198.51.100.10,203.0.113.0/24
# Format: comma-separated IPs or CIDR ranges
```
**Your home IP:** Run `curl ifconfig.me` to find it.

### Request Signing (Prevent Replay Attacks)
```bash
# Vercel → Environment Variables
# Name: REQUIRE_REQUEST_SIGNING
# Value: true
```
**Requires:** API clients that can sign requests with HMAC-SHA256.
The frontend doesn't need this (browser can't securely sign).

---

## 🔑 Using the API Outside the Browser

### cURL
```bash
export KEY="sk_fnd_a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef"

curl -H "X-Founder-Key: $KEY" https://your-app.vercel.app/api/agents
curl -H "X-Founder-Key: $KEY" https://your-app.vercel.app/api/config/status
```

### Postman / Insomnia
```
Header: X-Founder-Key
Value: sk_fnd_a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef
```

### Mobile App / CLI Tool
```typescript
// Add to every request
headers['X-Founder-Key'] = 'sk_fnd_a1b2c3d4e5f6...';
```

### With Request Signing (if enabled)
```typescript
import { createHmac } from 'crypto';

function signRequest(body: string, masterKey: string) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac('sha256', masterKey)
    .update(`${timestamp}.${body}`)
    .digest('hex');
  return { 'X-Request-Timestamp': timestamp, 'X-Request-Signature': signature };
}
```

---

## 👻 What Attackers See

```bash
# No key
$ curl https://your-app.vercel.app/api/agents
{"error":"Not found"}                    # 404 - looks empty

# Wrong key
$ curl -H "X-Founder-Key: wrong" https://your-app.vercel.app/api/agents
{"error":"Not found"}                    # Still 404 - no hint

# Rate limited (6th request in 1 min)
$ for i in {1..6}; do curl -H "X-Founder-Key: $KEY" https://your-app.vercel.app/api/agents; done
{"error":"Not found"}                    # 404 - banned 1 hour

# Nmap scan
$ nmap -sV your-app.vercel.app
# Just sees Vercel edge — zero API surface visible
```

---

## 📊 What You See in Logs

```
Vercel Dashboard → Functions → Logs

[OK] 200 GET /api/agents        ip=203.0.113.45  key=sk_fnd_abc***  user=founder
[OK] 200 GET /api/config/status ip=203.0.113.45  key=sk_fnd_abc***  user=founder

[BLOCKED] 404 GET /api/agents   ip=45.77.123.12  key=MISSING        reason=missing-key
[BLOCKED] 404 GET /api/agents   ip=45.77.123.12  key=wrong_key      reason=invalid-key
[BLOCKED] 404 GET /api/agents   ip=198.51.100.5  key=sk_fnd_abc***  reason=rate-limited
```

---

## 🔄 Rotating the Key (Yearly Recommended)

```bash
# 1. Generate new key
openssl rand -hex 32
# → sk_fnd_NEW_KEY_HERE

# 2. Update Vercel (both vars)
# FOUNDER_MASTER_KEY = sk_fnd_NEW_KEY_HERE
# VITE_FOUNDER_KEY = sk_fnd_NEW_KEY_HERE

# 3. Update local .env.local
# FOUNDER_MASTER_KEY=sk_fnd_NEW_KEY_HERE
# VITE_FOUNDER_KEY=sk_fnd_NEW_KEY_HERE

# 4. Redeploy
git commit --allow-empty -m "Rotate fortress key" && git push
```

**Zero downtime.** Old key stops working instantly; new key works immediately.

---

## 🆘 Troubleshooting

| Issue | Fix |
|-------|-----|
| `404 Not Found` on all API calls | Check `FOUNDER_MASTER_KEY` in Vercel matches `.env.local` exactly |
| `Server misconfigured` (500) | `FOUNDER_MASTER_KEY` not set in Vercel backend env vars |
| Frontend loads but no data | Check `VITE_FOUNDER_KEY` in Vercel frontend env vars |
| Rate limited on localhost | Increase `RATE_LIMIT_MAX_REQUESTS` in `server/middleware/fortress.ts` |
| IP blocked | Check `ALLOWED_IPS` doesn't include your current IP |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        VERCEL EDGE                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  REQUEST → [Fortress Middleware] → YOUR API ROUTES             │
│                │                                              │
│                ├── Layer 1: Master Key (X-Founder-Key)        │
│                ├── Layer 2: Rate Limit (30/min/IP)            │
│                ├── Layer 3: IP Allowlist (optional)           │
│                └── Layer 4: Request Signing (optional)        │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Files:**
- `server/middleware/fortress.ts` — All protection logic
- `server/env.ts` — Zod-validated env vars
- `src/api/client.ts` — Auto-sends key from `VITE_FOUNDER_KEY`

---

## ✅ Checklist Before Going Live

- [ ] `FOUNDER_MASTER_KEY` set in Vercel (backend)
- [ ] `VITE_FOUNDER_KEY` set in Vercel (frontend) — **same value**
- [ ] `.env.local` created locally with both keys
- [ ] `npm run build` passes locally
- [ ] `git push` deploys successfully
- [ ] Dashboard loads at `https://your-app.vercel.app`
- [ ] API calls work (check Network tab → `X-Founder-Key` header sent)
- [ ] Vercel Function Logs show `user=founder` for your requests

---

## 🎉 You're Live!

Your Business OS now runs behind a cryptographic fortress. Only you (and anyone you give the key to) can access it. Sleep well. 🛡️

---

**Questions?** Check `server/middleware/fortress.ts` for the full implementation, or ask your AI copilot.