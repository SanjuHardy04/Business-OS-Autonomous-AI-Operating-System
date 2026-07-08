# SESSION CONTEXT — Last Session State (UPDATED 2026-07-08)

> Updated at end of each session. Auto-loaded for continuity.

---

## SESSION: 2026-07-08 — Custom AI Provider System + Per-Agent Model Overrides + Settings Overhaul

### What Happened

**Theme:** Runtime-extensible AI provider system — add any OpenAI-compatible provider at runtime, assign models per agent, expanded Settings UI.

---

### Architecture: Custom Provider System

Built a new provider layer that lets users add any OpenAI-compatible API provider at runtime from the UI — no code changes needed:

- **Generic OpenAI-compatible provider** (`server/ai/generic-provider.ts` — NEW, 71 lines)
  - Accepts `baseUrl`, `apiKey`, custom pricing
  - Handles rate limits (429), errors, model routing
  - Uses `getTokenBudget` for max tokens
  - Registers via `registerProvider()` in the router

- **Provider registration system** (`server/ai/router.ts` — MAJOR REFACTOR)
  - `registerProvider(name, provider)` / `unregisterProvider(name)` / `getRegisteredProviders()`
  - Built-in factory pattern: `BUILTIN_FACTORIES` maps provider names to constructors
  - Lazy provider instantiation from keystore
  - `refreshProviders()` rebuilds all provider instances from keystore
  - Active provider management (`setActiveProvider`, `getActiveProvider`, `getActiveProviderName`)
  - Provider detection from model strings (`detectProvider`)
  - Custom providers take priority over built-in ones

- **Per-agent model overrides** (`server/ai/agent-models.ts` — NEW, 14 lines)
  - `getAgentModelOverride(agentId)`, `setAgentModelOverride(agentId, model)`
  - Router checks agent override before falling through to route-based model

- **Cost manager updates** (`server/ai/cost-manager.ts`)
  - Custom provider pricing support
  - Cost tracking for custom models

- **Model router updates** (`server/ai/model-router.ts`)
  - `detectProvider(model)` — maps model strings to provider names
  - Added provider prefix detection: `deepseek-*` → deepseek, `glm-*` → zhipu
  - Updated model definitions (Claude 5 family, GPT-5.4, Gemini 3.x, DeepSeek V4, GLM 5.x)

### Frontend: Command Center Overhaul

- **Settings UI** (`src/components/Settings.tsx` — MAJOR EXPANSION, 282 lines added)
  - 6-tab layout: General, AI Providers, Agent Models, Backup, Growth, Connections, System
  - **General Tab**: System status (data dir, size, AI provider, agents), business info, notifications, storage backend
  - **AI Providers Tab**: API keys for 5 providers (Anthropic, OpenAI, Google, DeepSeek, Zhipu AI), default config (active provider, model, budget, autonomy), **custom provider management** (add by name+baseURL+key+pricing, test connection, remove)
  - **Agent Models Tab**: Per-agent model assignment dropdown (CLI-style select with optgroups for Claude, OpenAI, Google, DeepSeek, Zhipu, and Custom providers)
  - **Backup Tab**: Health dashboard, schedule config, backup/restore/verify/offsite upload
  - **System Tab**: Health check viewer, data export, agent restart

### API Layer

- **API Client** (`src/api/client.ts` — updated)
  - New endpoints: `cost.providers()`, `cost.addProvider()`, `cost.removeProvider()`, `cost.testProvider()`
  - New endpoints: `cost.agentModels()`, `cost.setAgentModel()`, `cost.resetAgentModel()`
  - `config.key()` now supports `deepseek`, `zhipu` provider keys
  - `config.defaults()` / `config.saveDefaults()` — active provider support
  - `config.status()` — expanded response (activeProvider, configuredProviders, dataSize)
  - Better error messages (timeout, network, 403, 413, 429, 500)

- **AI Cost Routes** (`server/routes/ai-cost.ts` — expanded)
  - `GET /api/ai-cost/providers` — list registered providers
  - `POST /api/ai-cost/providers` — register a provider
  - `DELETE /api/ai-cost/providers/:name` — unregister a provider
  - `POST /api/ai-cost/providers/test` — test a provider connection
  - `GET /api/ai-cost/agent-models` — list agent model overrides
  - `POST /api/ai-cost/agent-models/:agentId` — set agent model
  - `DELETE /api/ai-cost/agent-models/:agentId` — reset agent model

### New Provider Support

- **DeepSeek** — API key in keystore, provider detection, model routing
- **Zhipu AI (GLM)** — API key in keystore, provider detection, model routing
- **Generic custom providers** — any OpenAI-compatible API, runtime registration

### Backend Changes

- **Keystore** (`server/keystore.ts`) — supports `deepseek`, `zhipu` keys
- **Config** (`server/config.ts`) — defaults include activeProvider, defaultModel, autonomyLevel
- **Bootstrap** (`server/bootstrap.ts`) — provider initialization, custom provider state loading
- **Policy engine** (`server/policy/engine.ts`) — minor updates
- **SOP engine** (`server/sop/engine.ts`) — minor updates
- **Dashboard aggregator** (`server/dashboard/aggregator.ts`) — minor updates

### Key Learnings
- Generic OpenAI-compatible provider is ~70 lines of clean TypeScript — the `chat/completions` endpoint is effectively an industry standard
- Custom providers need to be persisted and re-registered on server restart
- Per-agent model overrides let you optimize cost/quality per agent (e.g., cheap model for summarization, expensive model for decision-making)

### Files Created
| File | Lines | Description |
|------|-------|-------------|
| `server/ai/generic-provider.ts` | 71 | Generic OpenAI-compatible provider for custom APIs |
| `server/ai/agent-models.ts` | 14 | Per-agent model override system |

### Files Significantly Modified
| File | Change | Description |
|------|--------|-------------|
| `server/ai/router.ts` | Major refactor | Provider registration, custom providers, agent overrides, hallucination check |
| `server/ai/model-router.ts` | Updated | `detectProvider()`, new models (Claude 5, GPT-5.4, Gemini 3.x, DeepSeek V4) |
| `server/ai/cost-manager.ts` | Updated | Custom provider pricing, cost tracking improvements |
| `src/components/Settings.tsx` | +282 lines | 6-tab Command Center, custom provider UI, agent model UI, backup mgmt |
| `src/api/client.ts` | +18 lines | New API endpoints for custom providers, agent models, backup |
| `server/routes/ai-cost.ts` | Expanded | Provider CRUD, agent model overrides, provider testing |
| `server/config.ts` | Expanded | Defaults include activeProvider, expanded status |
| `server/bootstrap.ts` | Expanded | Provider initialization, custom provider loading |
| `server/keystore.ts` | Updated | DeepSeek + Zhipu key support |
| `package.json` | Reformatted | Whitespace-only changes |

### Current State
- **20 systems shipped** (Phase 1: 10/10, Phase 2: 8/11 + 2 prep systems)
- **Custom AI Provider System** — runtime-add any OpenAI-compatible provider
- **Per-Agent Model Overrides** — assign specific models to specific agents
- **Command Center Settings** — fully interactive 6-tab settings page
- **Pending**: 112 systems remaining (Phase 3+)

### Git State
- **Branch:** main
- **Uncommitted:** 24 modified files, 2 new files — mainly the Custom Provider System and Settings overhaul

### Next Steps
- Await Boss instruction — Phase 3 systems (#18 Model Eval Lab, #17 Memory & Context, #21 Kill Switch, #22 Comms Hub, etc.) or other direction

---
## Session Audit
- **Session score:** 8/10
- **Systems touched:** Custom Provider System, Agent Models, Settings UI
- **Systems completed:** Custom Provider System (runtime-extensible), Agent Model Overrides (per-agent), Settings Overhaul (6-tab)
- **Token estimate:** ~85k
- **Escalations:** 0
- **Blockers:** None
- **loop-run-log:** ✅ Updated
