# 🏪 How to Install, Host & Deploy AethOS (The "Open Your Store" Edition)

**Reading time:** 10 minutes  
**Difficulty:** If you can copy-paste, you can do this

---

## 🧠 The Big Picture — It's Like Opening a Store

| Step | Real World | Tech World |
|------|-----------|------------|
| **1. Install** | 🛠️ Build your store shelves | Clone the repo + install dependencies |
| **2. Host** | 🏢 Rent a store space | Put frontend on Cloudflare, backend on Railway |
| **3. Deploy** | 🚪 Open the doors | Push code → auto-deploys → site goes live |
| **4. Connect** | 🔌 Plug in the cash register | Frontend talks to backend via API |
| **5. Go Live** | 📍 Put up your sign | Custom domain + SSL + monitoring |

**Your AethOS setup has two parts:**
- **Frontend** 🖥️ = The website customers see (React + Vite, lives on Cloudflare Pages)
- **Backend** 🧠 = The brain doing all the work (Node.js + Hono, lives on Railway)

They talk to each other over the internet (API calls), and the backend needs keys to talk to AI services (Claude, Gemini, etc.).

---

## 🪜 Step 0: What You Need Before Starting

```
📦 A GitHub account (free)      → https://github.com/signup
☁️ A Cloudflare account (free)  → https://dash.cloudflare.com/signup
🚂 A Railway account (free)     → https://railway.app/
🔑 API keys for the AI services you want to use
   (see your .env.example file for the full list)
```

That's it. You don't need to install anything on your computer except **Git** and **Node.js**.

---

## 🔧 Step 1: Install (Build Your Store)

### The Magic Command (Coming Soon)

One day you'll run:

```bash
curl -fsSL https://aethos.ai/install.sh | bash
```

Or if you prefer npm:

```bash
npm install -g aethos
aethos setup
```

This will:
1. Clone the latest AethOS code 📥
2. Install all dependencies (frontend + backend) 📦
3. Ask you for your API keys in a friendly wizard 🧙
4. Generate your `.env` file so everything connects 🔐
5. Test that everything works ✅

### For Now (Manual Install)

Since the auto-installer isn't built yet, here's the manual way:

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_ORG/aethos.git
cd aethos

# 2. Install dependencies
npm install

# 3. Create your env file (copy the template)
cp .env.example .env

# 4. Open .env and fill in your API keys
#    (use Notepad, VS Code, or any text editor)
```

**What's in `.env`?** Secret keys your backend needs:
- `ANTHROPIC_API_KEY` = talks to Claude 🧠
- `GOOGLE_API_KEY` = talks to Gemini
- `SUPABASE_URL` + `SUPABASE_KEY` = your database
- `SESSION_SECRET` = keeps user logins secure
- And a few others (see the file for descriptions)

> 💡 **Pro tip:** Don't share your `.env` file with anyone. It's like your store's safe combination.

---

## ☁️ Step 2: Host (Rent Your Space)

Your store has two rooms:

### The Showroom (Frontend → Cloudflare Pages)

**Cloudflare Pages** is like renting a storefront in the best mall in the world — it's free, fast, and your shop loads instantly for customers in Tokyo, London, and New York.

**What to do:**

```bash
# 1. Build your frontend
npm run build
# This creates a "dist/" folder — the final website files

# 2. Commit and push to GitHub
git add .
git commit -m "Ready to deploy"
git push
```

**3. Connect to Cloudflare Pages:**
1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. Click **Pages** → **Create a project** → **Connect to Git**
3. Pick your AethOS repo
4. Set build settings:
   - **Build command:** `npm run build`
   - **Build output:** `dist`
5. Click **Save and Deploy** ✅

Cloudflare will now auto-deploy every time you `git push`. 🔄

### The Warehouse (Backend → Railway)

**Railway** is like renting warehouse space where the brain of your store lives. It runs your backend 24/7.

**What to do:**

1. Go to [Railway](https://railway.app/) and sign in with GitHub
2. Click **New Project** → **Deploy from GitHub repo**
3. Pick your AethOS repo
4. Railway auto-detects it's a Node.js project — nice! 🎉

**5. Add your environment variables:**
- In Railway, go to your project → **Variables**
- Add every variable from your `.env` file
- Railway encrypts them — they're safe 🔒

**6. Set the start command:**
- Go to **Settings** → **Deploy**
- Set **Start Command** to: `npm run server:node`

Railway will build and start your backend. Every time you push to GitHub, it auto-deploys.

---

## 🚀 Step 3: Deploy (Open Your Doors)

This is the fun part. Once both are set up:

### First Deploy

1. Push a change to GitHub
2. Cloudflare Pages builds the frontend 🎨
3. Railway builds the backend 🧠
4. Both auto-deploy when ready

**It looks like magic, but here's what happens:**

```
You: git push
     ↓
GitHub: "Hey Cloudflare + Railway, new code!"
     ↓
Cloudflare: Builds frontend → Deploys to 200+ locations worldwide 🌍
Railway: Builds backend → Starts the server with your env vars ⚡
     ↓
Your site is live! 🎉
```

### How Frontend and Backend Talk

The frontend doesn't know where the backend lives by default. You need to tell it:

1. In Cloudflare Pages → go to your project → **Settings** → **Environment Variables**
2. Add a variable:
   - **Name:** `VITE_API_URL`
   - **Value:** Your Railway app URL (looks like `https://aethos-production.up.railway.app`)

Now your frontend knows where to send API calls. 🔗

---

## 🌐 Step 4: Go Live (Put Up Your Sign)

### Custom Domain

Instead of `your-project.pages.dev`, use your own domain:

```bash
# In Cloudflare Pages → your project → Custom domains
yourstore.com   → looks professional
aethos.yourco.com → if your company already has a domain
```

1. Buy a domain from Cloudflare ($8-12/year) or use one you already own
2. In Cloudflare Pages → **Custom domains** → add it
3. Cloudflare handles the SSL certificate automatically 🔒
4. Your site is now HTTPS-secure with the green padlock ✓

### SSL (The Green Padlock)

Both Cloudflare and Railway give you SSL for free. That means:
- All data between customers and your site is encrypted 🔐
- Browsers show the 🔒 padlock (builds trust)
- Google ranks HTTPS sites higher 📈

### Monitoring (Keep an Eye on Things)

```bash
✅ Cloudflare Analytics → See visitor count, page speed, errors
✅ Railway Dashboard  → See server CPU, RAM, uptime
✅ Console            → Railway shows live server logs
✅ Uptime monitoring  → Free: UptimeRobot sends you an alert if site goes down
```

When something breaks (and it will — that's normal):
1. Check Railway logs for error messages
2. Check Cloudflare analytics for traffic spikes
3. Fix the issue, push to GitHub, deploy again

---

## 🔄 Life of a Change

You want to update your store's front page:

```bash
# 1. Edit your code
code src/App.tsx     # Or any text editor

# 2. Commit and push
git add .
git commit -m "Updated landing page"
git push
```

Three minutes later, your site is updated worldwide. No FTP, no SSH, no server management. Just push and it's live. ✨

---

## 🆘 The Oops Button (Troubleshooting)

### "I see a blank white page"
```
→ Check Cloudflare build logs — did the build succeed?
→ Check if VITE_API_URL is set correctly
→ Open browser console (F12) — any red errors?
```

### "The backend isn't responding"
```
→ Check Railway — is the app running or crashed?
→ Check Railway logs — is there an error message?
→ Did you add ALL env variables from your .env?
```

### "I need to start over"
```bash
# Railway: Delete project → Create new → Re-deploy
# Cloudflare: Delete project → Create new → Connect Git
# Or just fix and re-push — faster than starting over
```

### "What's the password / how do I log in?"
```
The backend uses session-based auth. First user to register becomes admin.
If you lost access → check your database (Supabase dashboard).
```

---

## 📋 Quick Start Checklist

```
[ ] GitHub account created
[ ] Cloudflare account created
[ ] Railway account created
[ ] Repo cloned locally
[ ] `npm install` ran successfully
[ ] `.env` file created with API keys
[ ] Frontend builds with `npm run build`
[ ] Cloudflare Pages connected to GitHub
[ ] Railway project connected to GitHub
[ ] Env vars added to Railway
[ ] VITE_API_URL set in Cloudflare
[ ] Custom domain configured (optional)
[ ] Site loads in browser ✅
```

---

## 🧪 What About Running Locally?

Before deploying, you'll probably want to test on your own computer:

```bash
# 1. Start the backend
npm run server:node
# Backend runs at http://localhost:3001

# 2. In a new terminal, start the frontend
npm run dev
# Frontend runs at http://localhost:5173

# 3. Open http://localhost:5173 in your browser
# Frontend auto-connects to your local backend
```

Changes you make to code appear instantly (hot reload). When everything looks good, commit and push to deploy. 🚀

---

## 📖 Where to Go Next

| Guide | What It Covers |
|-------|---------------|
| `FINAL_PRODUCTION_SETUP.md` | The detailed technical deployment guide |
| `DEPLOY_VERCEL_FORTRESS.md` | Alternative: deploy on Vercel instead |
| `server/` | The backend code (routes, DB, AI logic) |
| `client/` | The frontend code (pages, components, UI) |

**Questions?** Every error message is Google-able. Every problem has been solved before. You got this. 💪

---

*Remember: Amazon didn't start as a trillion-dollar store. It started with one line of code pushed to one server. Your AethOS journey starts the same way.* 🚀
