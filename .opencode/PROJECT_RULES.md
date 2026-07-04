# PROJECT RULES — Coding Standards & Conventions

> These rules apply to ALL code written in this project. Every session must follow them.

---

## LANGUAGE & TYPESCRIPT

- **TypeScript strict mode** — always
- **No `any`** — use `unknown` or proper types
- **No `as unknown`** — fix the type properly
- **No non-null assertions (`!`)** — use optional chaining `?.` or nullish coalescing `??`
- **`const` over `let`** — never `var`
- **Named exports** — prefer over default exports
- **Zod for all external input** — API payloads, env vars, user input

## CODE STYLE

- **No comments** unless explicitly asked
- **Self-documenting code** — clear variable/function names
- **4-space indentation** (consistent with existing code)
- **File naming:** kebab-case for files, camelCase for variables/functions, PascalCase for components/classes

## ARCHITECTURE

- **Frontend:** React 19 + Vite 6 + Tailwind 4 + Zustand
- **Backend:** Hono 4 + tsx runtime
- **Database:** Drizzle ORM + Postgres (Supabase fallback)
- **Validation:** Zod schemas at API boundaries
- **Storage:** Local-first (`~/.business-os/`), encrypted at rest

## DEPENDENCY RULES

- **NEVER install packages without founder approval**
- **Main OS is Windows — terminal runs inside WSL** ⚠️
- **Never install Linux-specific packages** (`@esbuild/linux-x64`, etc.) without explicit approval
- I output exact commands for you to run — you paste and install yourself
- Check existing deps in `package.json` before suggesting new ones
- Prefer built-in solutions over new dependencies
- If a package is needed, explain WHY and WHAT version

## FILE OPERATIONS

- **Read before edit** — always read a file before modifying
- **No blind overwrites** — preserve existing code, make surgical edits
- **Co-locate types** — keep types near their usage, no global `types.ts`
- **Barrel files (`index.ts`)** only when module is stable

## GIT RULES

- **No commits without explicit approval**
- **No `git reset --hard`** or `git clean -fd` without confirmation
- **No force pushes** without explicit approval
- Write clear commit messages matching repo style

## API DESIGN

- **RESTful conventions** — proper HTTP methods and status codes
- **Zod validation** on all request bodies
- **Typed errors** — no `catch(e: any)`
- **Structured responses** — consistent JSON shape

## SECURITY

- **Never expose secrets** in code or logs
- **Zod validate all external input**
- **Encrypted storage** for API keys (AES-256-GCM)
- **No secrets in .env** committed to git

## SKILL GATE — AI Tool Suggestion Protocol

- **I never auto-run any skill or tool** without explicit Boss approval
- **After every task**, I may *propose* running a skill with:
  - **What** the skill is and what it does
  - **Why** it's relevant to what was just built
  - **How** it works (what it checks, analyzes, or tests)
- Boss says yes/no. Only then I run it.
- This applies to all skills: `/cso`, `/review`, `/design-review`, `/benchmark`, `/plan-eng-review`, `/qa`, `/investigate`, etc.
- This rule is permanent. Not removable unless Boss explicitly says so.

## SESSION MEMORY — Cross-Session Continuity

- **No static memory files** — I analyze the project fresh each session
- `PROJECT_MEMORY.md`, `.opencode/PROJECT_RULES.md`, `.opencode/BUILD_STATUS.md` exist as reference but I don't treat them as canonical
- I read actual source files, configs, and git state to understand current state
- At end of each session: update `SESSION_CONTEXT.md` with what happened, decisions made, next steps
- The 68-system roadmap (`MISSING_FEATURES_TODO.md`) is the master plan — I reference this

## SESSION SAVE PROTOCOL — "save this session" Command

When Boss types **"save this session"**, I immediately update ALL 4 files:

| File | Update |
|------|--------|
| `PROJECT_MEMORY.md` | Current state, next steps, build progress |
| `.opencode/BUILD_STATUS.md` | Mark checkboxes, update progress % |
| `.opencode/SESSION_CONTEXT.md` | Full session log: what happened, decisions, next steps |
| `.opencode/PROJECT_RULES.md` | Add any new rules learned this session |

Purpose: Another AI agent (Cursor, Windsurf, etc.) reads these files next session and understands **everything** without re-explanation.

## AUTO-SUGGEST SKILL — After Every Task

After every task completion and every session end, I **automatically suggest** the most relevant gstack skill:

| I Show | Example |
|--------|---------|
| **Skill name** | `/review` |
| **Why this skill** | "Phase 8.1 just built — 1,200 lines of new aggregation code" |
| **Reason to run** | "Catches bugs, security holes, edge cases before UI is built on top" |

### Skill Decision Map (Auto-Suggest)

| After Building | Suggest | Why |
|---------------|---------|-----|
| New code / feature | `/review` | Staff engineer code review |
| Something feels wrong | `/investigate` | Root cause debugging |
| Before deploy | `/ship` | Full release pipeline |
| After deploy | `/qa` | Real browser QA testing |
| Security-sensitive | `/cso` | OWASP + STRIDE audit |
| Design change | `/design-review` | Visual design audit |
| Performance change | `/benchmark` | Core Web Vitals measurement |
| Need clarity | `/plan-ceo-review` | CEO-level strategy check |

Boss says yes/no. Only then I run it.

## BUILD PROCESS

- **One system at a time** — complete before starting next
- **Founder approval required** before each build
- **Explain what you're building** — then wait for approval
- **Update MISSING_FEATURES_TODO.md** after each completed system
- **Update SESSION_CONTEXT.md** at end of each session

## TESTING

- **Type check** after changes: `npm run lint`
- **Test manually** when possible
- **Edge cases:** empty arrays, zero values, missing data, network failures
- **Error boundaries** — handle failures gracefully

## PRODUCTION-READINESS — Non-Negotiable Mandate 🔴

**Every system, every feature, every line of code must pass ALL of these. No exceptions. No "TODO later".**

### 🏭 Production-Ready
- 📦 **Zero new dependencies** without explicit approval
- 🗄️ **Encrypted at rest** — all secrets AES-256-GCM
- ✍️ **Atomic file writes** — `.tmp` → `rename`, never partial writes
- 🔒 **Concurrency guards** — mutex for shared state, no race conditions
- 📉 **Memory caps** — never unbounded arrays (max 10K snapshots, 200 logs, etc.)
- 🩺 **Health endpoints** — every system has a health check
- 📝 **Structured logging** — `[TIMESTAMP] [SYSTEM] [LEVEL] message {extra}`

### ⚔️ Worst-Case Coverage — Check Every System For:
- [ ] **Backend down** — frontend shows cached data + "🔴 Backend offline" banner
- [ ] **API timeout/slow** — promise timeout per section + partial data
- [ ] **Empty state** — fresh install, no data yet → meaningful CTA, not error
- [ ] **Corrupt data file** — JSON parse fails → try `.bak` → try last snapshot → log + recover
- [ ] **Disk full** — check space before write → skip + alert
- [ ] **Concurrent writes** — atomic `.tmp`→`rename` + in-memory mutex
- [ ] **Memory leak** — capped arrays, cleanup intervals, no growing listeners
- [ ] **Network offline** — "📡 Offline — cached data" banner
- [ ] **Stale data** — show "last updated" timestamp + "stale" warning if >threshold
- [ ] **Single component fail** — ErrorBoundary per widget → parent still renders
- [ ] **Zod validation fail** — log + return minimal valid response, never crash
- [ ] **Rate limit** — token bucket per endpoint, reject with 429
- [ ] **Auth bypass** — every endpoint checks founder master key
- [ ] **Webhook flood** — signature verification + rate limiter
- [ ] **No API keys** — "demo mode" with realistic mock data + CTA to configure

### 🌍 Real-World Ready
- **Webhook receivers** — Stripe, Intercom, Pingdom, Custom (POST + verify)
- **Manual entry fallback** — every metric can be entered by hand (no dependency on external services)
- **Data source attribution** — every number shows WHERE it came from (📝 Manual / 💳 Stripe / 🧮 Calculated / 🤖 Estimated)
- **Multi-provider fallback** — if Anthropic fails, try OpenAI, try Gemini

### ⚡ Real-Time
- **30s polling** minimum (WebSocket upgrade later)
- **Anomaly detection** on every snapshot (server-side)
- **Stale data thresholds** — yellow banner if >5min, red if >15min
- **Background tab** — pause polling on hidden, resume on visible
- **Manual refresh** — always available, always works

### 🎯 Edge Cases (Every Component Check)
- Loading state (skeleton shimmer)
- Empty state (no data → "Connect your first source" CTA)
- Error state (specific message + retry button)
- Success state (checkmark animation)
- Stale state ("data X min old" warning)
- Offline state ("no connection" banner)
- Partial state (some widgets loaded, some failed)
- Mobile viewport (collapsible, priority order)
- Keyboard navigation (Tab, Enter, Esc, shortcuts)
- Reduced motion (`prefers-reduced-motion`)

## PERFORMANCE

- **Lazy load** heavy components
- **Memoize** expensive computations
- **Avoid inline styles** — use Tailwind classes
- **Optimize images** — proper sizing, format, lazy loading

## ACCESSIBILITY

- **Semantic HTML** — proper elements, not divs for everything
- **Keyboard navigation** — all interactive elements focusable
- **ARIA labels** — where semantic HTML isn't enough
- **Color contrast** — minimum 4.5:1 ratio
