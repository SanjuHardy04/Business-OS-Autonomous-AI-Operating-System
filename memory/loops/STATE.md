# STATE.md — Loop Build State

> **Source of truth for the build loop.** Read before every phase. Write after every phase.

---

## CURRENT BUILD SESSION

| Field | Value |
|---|---|
| Date | 2026-07-16 |
| Loop Status | READY |
| Current Phase | P2 — Security + Manifests + Routing + Akari DM ⏳ Active |
| Progress | 42/136 total (P0: 11/11 ✅, P1-A: 2/2 ✅, P1-B: 3/3 ✅, P1-C: 5/5 ✅, P1-D: 6/6 ✅, P1-E: 3/3 ✅, P2: 12/21 ✅) |
| Next Item | #43 Credential Manager |
| Attempt Count (current item) | 0 |
| Feature Failures Total | 0 |
| Last Failure Reason | — |
| Readiness Level | L1 — Report |

---

## COMPLETED ITEMS

| # | Item | File | Tests | Built |
|---|---|---|---|---|
| 1 | AgentRuntime class | `server/agents/agent-runtime.ts` | 26 ✅ | ✅ |
| 2 | Streaming AI Provider | `server/ai/*-stream.ts` + `router.ts` | 41 + 10 ✅ | ✅ |
| 3 | Tool Registry | `server/agents/tool-registry.ts` | 36 ✅ | ✅ |
| 4 | Tool-Use Protocol (ReAct) | `server/tools/protocol.ts` | 21 ✅ | ✅ |
| 5 | Tool Descriptor System | `server/tools/descriptor*.ts` | 32 + 18 ✅ | ✅ |
| 6 | Wire Up Existing Infrastructure | Routes + runtime integration | ✅ | ✅ |
| 10 | Agent Event Emitter | `server/agents/stream-types.ts` | ✅ | ✅ |
| 7 | Agent Configuration System | `server/agents/agent-config-types.ts` + `agent-config-store.ts` + `agent-config-seeds.ts` + `routes/agent-config.ts` | 39 ✅ | ✅ |
| 8 | Agent Lifecycle Management | `server/agents/lifecycle.ts` + `routes/agents.ts` (lifecycle routes) | 46 ✅ | ✅ |
| 9 | Agent Session Manager | `server/agents/session-manager.ts` + `server/agents/session-types.ts` + `server/agents/session-store.ts` + `routes/agents.ts` (session routes) | 40 ✅ | ✅ |
| 11 | Agent Queue System | `server/agents/queue.ts` + `server/routes/agent-queue.ts` | 49 ✅ | ✅ |
| 12 | Sequential Pipeline | `server/agents/pipelines/sequential.ts` | ✅ | ✅ |
| 13 | Manager-Worker Pipeline | `server/agents/pipelines/manager-worker.ts` | ✅ | ✅ |
| 14 | Swarm (MoA) | `server/agents/pipelines/swarm.ts` | ✅ | ✅ |
| 15 | Orchestrator-Worker | `server/agents/pipelines/orchestrator-worker.ts` | ✅ | ✅ |
| 16 | Supervisor | `server/agents/pipelines/supervisor.ts` | ✅ | ✅ |
| 17 | Steering Override | `server/agents/pipelines/steering-override.ts` | ✅ | ✅ |
| 18 | Tool Execution Result Router | `server/agents/tool-result-router.ts` | ✅ | ✅ |
| 19 | LLM Fallback (Smart Retry) | `server/agents/llm-fallback.ts` | ✅ | ✅ |
| 20 | Cost Limiter | `server/agents/cost-limiter.ts` | ✅ | ✅ |
| 21 | Token Tracker | `server/agents/token-tracker.ts` | ✅ | ✅ |
| 24 | Bad JSON Recovery | `server/agents/errors/bad-json.ts` | 40 ✅ | ✅ |
| 22 | Unicode Error Recovery | `server/agents/errors/unicode.ts` | 29 ✅ | ✅ |
| 25 | Network Timeout Recovery | `server/agents/errors/timeout.ts` | 36 ✅ | ✅ |
| 27 | Self-Healing Tool Calls | `server/agents/errors/self-heal-tools.ts` | 26 ✅ | ✅ |
| 23 | Auth/Key Expiry Recovery | `server/agents/errors/auth.ts` | 28 ✅ | ✅ |
| 26 | Provider Fallback Chain | `server/agents/errors/provider-fallback.ts` | 20 ✅ | ✅ |
| 28 | Agent Prompt Templates | `server/agents/prompts/templates.ts` | 18 ✅ | ✅ |
| 30 | Context Window Budget Management | `server/agents/context/budget.ts` | 25 ✅ | ✅ |
| 29 | Conversation Search & Retrieval | `server/agents/context/search.ts` | 21 ✅ | ✅ |
| 31 | Secret Redaction | `server/agents/security/redact.ts` | 27 ✅ | ✅ |
| 32 | SSRF Prevention | `server/agents/security/ssrf.ts` | 54 ✅ | ✅ |
| 33 | Runner Security | `server/agents/security/runner.ts` | 52 ✅ | ✅ |
| 34 | Tool Allowlists/Denylists | `server/agents/security/tool-access.ts` | 32 ✅ | ✅ |
| 35 | YAML Agent Manifests | `server/agents/manifests/manifest-types.ts` + `manifest-store.ts` + `manifest-loader.ts` + `manifest-routes.ts` + `manifest-seeds.ts` | 19 ✅ | ✅ |

---

## COMPLETED: #11 Agent Queue System

| Field | Value |
|---|---|
| File | `server/agents/queue.ts` |
| Tests | 49 ✅ |
| Routes | `server/routes/agent-queue.ts` at `/api/agent-queue` |
| Description | Per-agent priority queues (P1-P5), FIFO within priority, events (enqueued/started/completed/failed/cancelled/promoted), stats tracking, singleton export |
| Why | No queue = requests dropped when agent is busy |

---

## PENDING ITEMS

| # | Item | Files | Tests | Built |
|---|---|---|---|---|
| 35 | YAML Agent Manifests | `manifest-types.ts` + `manifest-store.ts` + `manifest-loader.ts` + `manifest-routes.ts` + `manifest-seeds.ts` | 19 ✅ | ✅ |
| 36 | Agent Health Probes | `health-probes.ts` | 27 ✅ | ✅ |
| 37 | Agent State Management | `state.ts` | 42 ✅ | ✅ |
| 38 | Multi-Provider Router | `routing/provider-router.ts` | 31 ✅ | ✅ |
| 39 | Auto Provider Failover | `routing/provider-failover.ts` | 19 ✅ | ✅ |

P2 active (9/21). Next: #40 Hybrid Local/Cloud (`server/agents/routing/hybrid-local-cloud.ts`)

---

## TOKEN ACCOUNTING (Session)

| Phase | Est Tokens | Actual Tokens | Delta |
|---|---|---|---|
| Triage | ~2k | — | — |
| Plan | ~15k | — | — |
| Build | ~200k-500k | — | — |
| Verify | ~30k | — | — |
| Update | ~5k | — | — |
| **Total** | **~300k-550k** | **—** | **—** |

---

## LOOP CONFIG

| Setting | Value |
|---|---|
| Max features per session | 10 |
| Max retries per feature | 3 |
| Token budget per session | 5M |
| Token budget warning | >80% consumed |
| Log file | `memory/loops/loop-run-log.md` |
| Learnings file | `memory/loops/learnings.md` |
| Accounting file | `memory/loops/token-accounting.md` |
| Constraints file | `memory/loops/loop-constraints.md` |
| Kill switch | `memory/loops/STOP` (touch to abort) |
