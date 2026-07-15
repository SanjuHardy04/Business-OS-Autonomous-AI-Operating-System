# STATE.md — Loop Build State

> **Source of truth for the build loop.** Read before every phase. Write after every phase.

---

## CURRENT BUILD SESSION

| Field | Value |
|---|---|
| Date | 2026-07-15 |
| Loop Status | READY |
| Current Phase | P0 — Agent Runtime + Intelligence |
| Progress | 7/11 P0 items done (7/136 total) |
| Next Item | #7 Agent Configuration System |
| Attempt Count (current item) | 0 |
| Feature Failures Total | 0 |
| Last Failure Reason | — |
| Readiness Level | L1 — Report (first triage run pending) |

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

---

## NEXT ITEM: #7 Agent Configuration System

| Field | Value |
|---|---|
| File | `server/agents/agent-config.ts` |
| Description | Per-agent config via JSON/YAML/TS. Typed config: model, system prompt, tools, memory, limits |
| Why | Without this, every agent is hardcoded in seed-data.ts. Deploy new agent = drop a config file |
| Reference | openclaw's `agent-runtime-config.ts` |
| Build Rules | 1) Build one item at a time. 2) Tests + working code + integration. 3) Copy patterns, not code. 4) Use existing infra. 5) Error handling not optional. |

---

## PENDING ITEMS (P0)

| Order | # | Item | File |
|---|---|---|---|
| 2 | 8 | Agent Lifecycle Management | `server/agents/lifecycle.ts` |
| 3 | 9 | Agent Session Manager | `server/agents/session-manager.ts` |
| 4 | 11 | Agent Queue System | `server/agents/queue.ts` |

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
