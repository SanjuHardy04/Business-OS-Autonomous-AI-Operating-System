# PROJECT MEMORY — Auto-Generated Context File

> **Purpose:** Single source of truth for this project. Any new chat session reads this file to understand everything without re-explanation.

---

## PROJECT IDENTITY

**Name:** Business OS — Autonomous AI Business Operating System
**Repository:** `support-analytics-dashboard`
**Location:** `/mnt/d/Projects/support-analytics-dashboard`
**Description:** A local-first, one-man autonomous AI Business Operating System. One human founder (Dubai, UAE), one laptop, one active product at a time. ALL business data stays LOCAL. AI providers are stateless API endpoints — never store business memory.

---

## TECH STACK

| Layer | Technology | Version |
|---|---|---|
| **Frontend** | React | 19 |
| **Build Tool** | Vite | 6.2 |
| **Styling** | Tailwind CSS | 4.1 |
| **UI Components** | shadcn/ui + Radix | latest |
| **State** | Zustand | 5.0 |
| **Backend** | Hono | 4.12 |
| **Runtime** | tsx (Node) | 4.21 |
| **Database** | Drizzle ORM + Postgres | 0.45 / 3.4 |
| **Supabase** | @supabase/supabase-js | 2.106 |
| **Validation** | Zod | 4.4 |
| **Animation** | Motion (Framer) | 12.23 |
| **Charts** | Recharts | 3.8 |
| **Icons** | Lucide React | 0.546 |
| **Language** | TypeScript | 5.8 (strict) |

---

## FOLDER STRUCTURE

```
support-analytics-dashboard/
├── src/                          # Frontend (React)
│   ├── App.tsx                   # Main app — view routing, state, polling
│   ├── main.tsx                  # Entry point
│   ├── types.ts                  # Shared types
│   ├── api/client.ts             # API client with org header injection
│   ├── context/OrgContext.tsx     # Organization context provider
│   ├── components/               # View components (15 files)
│   │   ├── Settings.tsx          # ⭐ Command center (keys, defaults, biz info, backup)
│   │   ├── MissionControl.tsx    # Main dashboard view
│   │   ├── SecurityCenter.tsx    # Security view
│   │   ├── FinOpsOverview.tsx    # Financial ops view
│   │   ├── KillSwitches.tsx      # Emergency shutdown view
│   │   └── ...                   # Other views
│   ├── hooks/                    # Custom React hooks
│   └── lib/utils.ts              # Utility functions
├── server/                       # Backend (Hono)
│   ├── index.ts                  # Server entry — init data dir, keystore, mount routes
│   ├── config.ts                 # Data dir manager, general settings, size utils
│   ├── keystore.ts               # AES-256-GCM encrypted API key vault
│   ├── store.ts                  # In-memory data store (Supabase fallback)
│   ├── types.ts                  # Backend type definitions
│   ├── env.ts                    # Environment vars (legacy fallback)
│   ├── auth.ts                   # Auth middleware
│   ├── seed-data.ts              # Seed data
│   ├── ai/                       # AI Provider Layer
│   │   ├── provider.ts           # Abstract AI provider interface
│   │   ├── anthropic.ts          # Claude adapter (Opus/Sonnet/Haiku)
│   │   ├── openai.ts             # GPT adapter (GPT-4o, o3)
│   │   ├── gemini.ts             # Gemini adapter (2.5 Pro, 2.0 Flash)
│   │   ├── router.ts             # Provider router (switch by Settings)
│   │   └── context.ts            # Business context packer for AI requests
│   ├── db/                       # Database layer
│   │   ├── index.ts              # DB connection (Supabase/Postgres)
│   │   ├── schema.ts             # Drizzle schema
│   │   ├── migrate.ts            # Migration runner
│   │   └── seed.ts               # Seed script
│   ├── middleware/                # Middleware
│   │   └── tenant.ts             # Multi-tenant middleware
│   └── routes/                   # API Routes
│       ├── agents.ts             # Agent CRUD + execution
│       ├── analytics.ts          # Analytics data
│       ├── approvals.ts          # Approval queue
│       ├── config.ts             # ⭐ Settings API (keys, defaults, settings, health, export, backup)
│       ├── logs.ts               # Audit logs
│       └── organizations.ts      # Org management
├── .opencode/                    # OpenCode project memory (auto-loaded)
│   ├── PROJECT_RULES.md          # Coding standards & conventions
│   ├── BUILD_STATUS.md           # 66 systems progress tracker
│   └── SESSION_CONTEXT.md        # Last session state & next steps
├── PROJECT_MEMORY.md             # This file — full project context
├── MISSING_FEATURES_TODO.md      # Master build roadmap (66 systems)
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
├── vite.config.ts                # Vite config
└── drizzle.config.ts             # Drizzle ORM config
```

---

## ARCHITECTURE

### Data Flow
```
Frontend (React/Vite :5173)
  ↓ fetch() with org header
Backend (Hono :3000)
  ↓ checks keystore for API keys
  ↓ routes to active AI provider
  ↓ packs business context from local config
AI Provider (Anthropic/OpenAI/Gemini)
  ↓ stateless API call
  ↓ returns response
Backend → Frontend (JSON)
```

### Storage
- **Primary:** In-memory store (`server/store.ts`) with Supabase fallback
- **Encrypted:** `~/.business-os/keys/` — API key vault (AES-256-GCM)
- **Settings:** `~/.business-os/config/settings.json` — general settings
- **Runtime data:** `~/.business-os/` with subdirs (config, data, vectors, keys, logs, backups)

### Key Design Decisions
1. **Local-first** — ALL business data on local disk, AI providers are stateless
2. **One product at a time** — founder runs ONE active product, not multiple
3. **Build order matters** — Phase 1 Foundation before Phase 2 Intelligence
4. **Founder approval gates** — every system requires explicit approval before building
5. **No packages without approval** — never install dependencies without asking
6. **Real AI last** — actual API integration comes after infrastructure is solid

---

## API ENDPOINTS

### Config (Settings Hub)
- `GET/POST /api/config/keys` — API key management (encrypted)
- `DELETE /api/config/keys/:provider` — Remove provider key
- `GET /api/config/keys/status` — Which providers have keys
- `POST /api/config/defaults` — Set default AI model/params
- `GET /api/config/defaults` — Get current defaults
- `GET/POST /api/config/settings` — General settings (biz name, notifications, backup)
- `GET /api/config/health` — System health check
- `POST /api/config/export` — Export all data as JSON
- `POST /api/config/restart-agents` — Restart all agents
- `POST /api/config/backup/run` — Trigger backup now
- `GET /api/config/backup/list` — List available backups

### Agents
- CRUD operations on agents
- Agent execution and status

### Analytics
- Dashboard data, metrics, charts

### Approvals
- Approval queue management

### Logs
- Audit log entries

### Organizations
- Multi-tenant org management

---

## DATABASE SCHEMA

**Tables (Drizzle):**
- `organizations` — Multi-tenant orgs
- `agents` — AI agents with status, config
- `agent_executions` — Execution history
- `approval_queue` — Pending approvals
- `audit_logs` — Activity audit trail
- `settings` — Org-level settings

**Note:** In-memory store is primary. Supabase/Postgres used as fallback when configured.

---

## BUILD PROGRESS

**Total Systems:** 66 across 11 phases
**Completed:** 2/66
**Current Phase:** Phase 1 — Foundation

| # | System | Status |
|---|---|---|
| 1 | Data Sovereignty & Local-First AI | ✅ DONE |
| 2 | Unified Settings Hub | ✅ DONE |
| 3 | Backup & Disaster Recovery | ⬜ NEXT |
| 4 | SOP Engine | ⬜ |
| 5 | AI Governance & Permission System | ⬜ |
| 6 | Decision Priority System | ⬜ |
| 7 | Universal Event System | ⬜ |
| 8 | Founder Control Dashboard | ⬜ |
| 9 | AI Policy Engine | ⬜ |
| 10 | Human Approval Workflow | ⬜ |

Full list: See `MISSING_FEATURES_TODO.md`

---

## RULES & CONSTRAINTS

1. **Founder approval required** before building each system
2. **One system at a time** — no parallel builds
3. **No packages without approval** — never install dependencies without asking
4. **No commits without approval** — only commit when explicitly asked
5. **TypeScript strict** — no `any`, no `as unknown`
6. **Zod on all inputs** — validate everything external
7. **Named exports preferred** over default exports
8. **No comments unless asked** — code should be self-documenting
9. **Real AI API integration comes last** — infrastructure first
10. **One active product at a time** — founder rule

---

## KNOWN ISSUES

1. **WSL timeout:** `tsx` hangs on import of `server/db/index.ts` (postgres + drizzle + supabase chain). Individual files compile fine. NOT caused by our changes. Blocks runtime testing in WSL environment.
2. **LSP errors in deleted files:** TeamManagement.tsx, CommandFlow.tsx — stale LSP cache, harmless.
3. **Agents show "offline":** Expected when no API keys configured.

---

## CURRENT STATE (Last Updated: 2026-07-02)

- **Git Branch:** `main`
- **Uncommitted Work:** 5 modified + 5 new files (systems #1 and #2)
- **Next Action:** Build #3 — Backup & Disaster Recovery (requires founder approval)
- **Blocked:** WSL tsx timeout for runtime testing

---

## QUICK REFERENCE

**Start dev servers:** `npm run dev:all` (Vite :5173 + Hono :3000)
**Start backend only:** `npm run server`
**Type check:** `npm run lint`
**Build:** `npm run build`
**Data directory:** `~/.business-os/`
**Master key:** `~/.business-os/keys/master.key`
**Settings:** `~/.business-os/config/settings.json`
