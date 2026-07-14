# 🏆 AGENT RUNTIME — Complete Build Todo List

> **Source:** `docs/architecture/MEGA_ADVANCED_AI_AGENTS_BLUEPRINT.md` (1246 lines from 7 repos)
> **Problem:** Our 38 agents are fake (static JSON, hardcoded logs, setTimeout simulations). All infrastructure exists (MCP, memory, CommBus, observability, policy, cost control) — but **zero agent runtime**.
> **Formula:** `AI Agent = LLM + System Prompt + Tools + Memory + Reasoning Pattern`
> **Core loop (~20 lines):** `LLM → tool call → execute → feed back → repeat`

## 🔥 BUILD STATUS — Current Phase: P0 (Items #1-#11)

| Phase | Status | Items | When |
|-------|--------|-------|------|
| **🔴 P0** — Agent Runtime + Intelligence | **BUILDING NOW** | #1-#11 | **Week 1-2** |
| 🟡 P1 — Orchestration + Context + RAG | ⏸ Deferred | #12-#30 | After Trial |
| 🟠 P2 — Security + Manifests + Routing | ⏸ Deferred | #31-#50 | After Trial |
| 🟢 P3 — Plugins + Blueprint + CLI + Scheduling | ⏸ Deferred | #51-#59 | After Trial |
| 🔵 P4 — Advanced Features | ⏸ Deferred | #60-#85 | After Trial |
| 🟣 P5 — Platform Infrastructure | ⏸ Deferred | #86-#101 | After Trial |

> **Why P0 first:** Our 38 agents are fake. ALL downstream systems (Devil's Advocate, Incident Response, Marketing Engine, etc.) require real agents. Build the engine, then everything else runs on it.

---

## 🔴 PRIORITY 0: IMMEDIATE (Week 1-2)

### P0-A: Agent Runtime (THE CORE)

- [ ] **1. AgentRuntime class** — Copy from openclaw `agent-loop.ts` (1128 lines) + hermes `run_agent.py` (~6000 lines). The `while(true)` loop: check steering → stream LLM → execute tools → check stop → drain queue → repeat. This is the engine under the hood.
  - `server/agents/agent-runtime.ts`

- [ ] **2. Streaming AI Provider** — Change from `Promise<AIResponse>` to `AsyncIterable<StreamEvent>`. Adopt openclaw streaming protocol: `text_delta`, `thinking_delta`, `tool_call`, `tool_result`, `error`, `done`.
  - `server/ai/providers/` — streaming protocol types + all 3 providers converted

- [ ] **3. Tool Registry** — Copy from hermes `tools/registry.py` (801 lines). Central registry where all tools registered with `@register_tool(name, category)`. Every agent sees only tools they are allowed to use.
  - `server/tools/registry.ts`

### P0-B: Tool-Use Protocol (ReAct)

- [ ] **4. Tool-Use Protocol** — LLM generates tool calls → system executes → feeds result back to LLM. The ReAct pattern: Reason → Act → Observe → Repeat.
  - `server/tools/protocol.ts`

- [ ] **5. Tool Descriptor System** — From openclaw. Tools declared with metadata (name, description, parameters, availability). System plans which tools to show LLM based on sandbox/user role before execution.
  - `server/tools/descriptor.ts`

- [ ] **6. Wire Up Existing Infrastructure** — Make agents actually call: CommBus (typed agent-to-agent messages), Memory System (working/episodic/semantic), MCP tools, Policy Engine, Event System, Approval System. Infrastructure is built — agents just need to call it.

---

> **⏸ P1-P5 are DEFERRED — Build P0 (#1-#11) first, then resume these after the 30-day trial.**

---

## 🟡 PRIORITY 1: NEXT (Week 3-4)

### P1-A: Multi-Agent Orchestration

- [ ] **7. Sequential Pipeline** — Agents chained in sequence: Agent1 → Agent2 → Agent3. Output of one is input to next. From Advanced-AI-Agents CrewAI patterns.
  - `server/agents/pipelines/sequential.ts`

- [ ] **8. Manager-Worker** — Manager decomposes task → spawns workers → synthesizes results. From openclaw subagent system.
  - `server/agents/pipelines/manager-worker.ts`

- [ ] **9. Swarm (Mixture of Agents)** — Multiple models (Claude, GPT-4, Gemini) each generate answer → synthesizer model combines best parts. 30% better output. From hermes MoA.
  - `server/agents/pipelines/swarm.ts`

### P1-B: Subagent System

- [ ] **10. Subagent Spawning** — Agent spawns child agents for subtasks. Each gets own context, tools, session. From openclaw `subagent-spawn.ts` (1744 lines).
  - `server/agents/subagent/spawn.ts`

- [ ] **11. Subagent Depth Control** — Max depth (default 5), max children (default 10), orphan timeout (30s). Prevents infinite spawning / runaway API bills.
  - `server/agents/subagent/config.ts`

- [ ] **12. Orphan Recovery** — If parent dies, children auto-killed. No zombie agents eating credits.
  - `server/agents/subagent/orphan-recovery.ts`

- [ ] **13. Subagent Steering** — User can interrupt a running agent mid-task via steering messages.
  - `server/agents/subagent/steering.ts`

### P1-C: Context Management

- [ ] **14. Context Assembly** — Build initial context from system prompt + user profile + recent history + tool descriptions.
  - `server/agents/context/assembly.ts`

- [ ] **15. Context Maintenance** — Keep context fresh across conversation turns, stay within token budget.
  - `server/agents/context/maintenance.ts`

- [ ] **16. Context Compression** — When >80% token limit reached, summarize old messages. Keep last 10 messages verbatim. From hermes context_compressor.py.
  - `server/agents/context/compression.ts`

### P1-D: Error Recovery

- [ ] **17. Unicode Error Recovery** — Clean text and retry if LLM returns bad encoding. From hermes.
  - `server/agents/errors/unicode.ts`

- [ ] **18. Auth/Key Expiry Recovery** — Auto-refresh credentials when API key expired. From hermes.
  - `server/agents/errors/auth.ts`

- [ ] **19. Bad JSON Recovery** — Retry with corrected prompt if LLM returns malformed JSON. From hermes.
  - `server/agents/errors/bad-json.ts`

- [ ] **20. Network Timeout Recovery** — Retry with longer timeout. From hermes.
  - `server/agents/errors/timeout.ts`

- [ ] **21. Provider Fallback Chain** — If Claude fails → switch to GPT-4 → switch to Gemini. Never breaks. From hermes.
  - `server/agents/errors/provider-fallback.ts`

- [ ] **22. Self-Healing Tool Calls** — If tool returns error, auto-retry with corrected parameters 3 times before escalating.
  - `server/agents/errors/self-heal-tools.ts`

---

## 🟠 PRIORITY 2: SOON (Week 5-6)

### P2-A: Security (NemoClaw Patterns)

- [ ] **23. Secret Redaction** — Auto-redact ALL secrets from logs, CLI output, debug dumps. Patterns: `sk-ant-*`, `sk-proj-*`, `nvapi-*`, `ghp_*`, `eyJ*` (JWTs), `-----BEGIN RSA-----`. From NemoClaw security/redact.ts.
  - `server/agents/security/redact.ts`

- [ ] **24. SSRF Prevention** — DNS pinning: validate every network call destination. Block private IPs (127.0.0.1, 10.x.x.x, 192.168.x.x), internal hostnames, `file://` protocol. From NemoClaw blueprint/ssrf.ts.
  - `server/agents/security/ssrf.ts`

- [ ] **25. Runner Security** — Reject NUL bytes (prevents CVE-2024-2798), quote shell args properly (prevents command injection), redact secrets from output, validate sandbox name (prevents path traversal). From NemoClaw runner.ts.
  - `server/agents/security/runner.ts`

- [ ] **26. Tool Allowlists/Denylists** — Per-agent: which tools are visible, which are blocked. Junior agents don't see `delete_database`.
  - `server/agents/security/tool-access.ts`

### P2-B: Agent Manifests (NemoClaw Pattern)

- [ ] **27. YAML Agent Manifests** — One file per agent defining everything: name, runtime, health probes, inference providers, model, memory providers, trust level, required approvals, MCP capabilities. From NemoClaw manifest.yaml pattern.
  - `server/agents/manifests/` + `agents/*/manifest.yaml`

- [ ] **28. Agent Health Probes** — `/health` endpoint per agent, smoke commands, timeout config.
  - `server/agents/manifests/health-probes.ts`

- [ ] **29. Agent State Management** — Current status (running/paused/errored), last active, config version.
  - `server/agents/manifests/state.ts`

### P2-C: Multi-Provider & Routing

- [ ] **30. Multi-Provider Router** — Route different sub-agents to different providers. Cheap Haiku for formatting, Opus for complex reasoning.
  - `server/agents/routing/provider-router.ts`

- [ ] **31. Auto Provider Failover** — If primary fails mid-conversation → auto-fallback to secondary → maintain context across switch.
  - `server/agents/routing/provider-failover.ts`

- [ ] **32. Hybrid Local/Cloud** — Start with local Llama for speed/cost. If task too complex → auto-escalate to Claude/GPT-4.
  - `server/agents/routing/hybrid-local-cloud.ts`

---

## 🟢 PRIORITY 3: PRODUCTION READY (Week 7-8)

### P3-A: Plugin Architecture (openclaw Pattern)

- [ ] **33. Plugin System** — Every feature is a plugin: LLM providers, channels, memory systems, tools. Core is tiny; everything else optional. Drop-in: add a provider = drop a plugin folder. From openclaw plugin-sdk + 156 bundled plugins.
  - `server/plugins/` — core + plugin loader

- [ ] **34. Plugin SDK** — Standard interface for writing plugins. Manifest, lifecycle hooks (onLoad, onUnload), dependency declarations.
  - `server/plugins/sdk.ts`

### P3-B: Blueprint Lifecycle (NemoClaw Pattern)

- [ ] **35. Blueprint System** — Agent = blueprint with full lifecycle: ONBOARD (install, verify, smoke test) → DEPLOY (start, connect health check) → SNAPSHOT (save ALL state: config, memory, credentials) → RESTORE (load on different machine) → MIGRATE (move machine to machine) → UNINSTALL (clean up resources). From NemoClaw blueprint/runner.ts.
  - `server/agents/blueprint/` — lifecycle + snapshot + restore

- [ ] **36. Agent Checkpoints** — Save agent state every 3 steps. If crashes → resume from checkpoint, not from start.
  - `server/agents/blueprint/checkpoints.ts`

### P3-C: CLI Tool (NemoClaw Pattern)

- [ ] **37. CLI Command Structure** — `aethos agents` (list), `aethos start ceo-ai` (start agent), `aethos status` (all agents health), `aethos deploy blueprint.yml`, `aethos snapshot ceo-ai`, `aethos gc` (garbage collect stopped agents). From NemoClaw oclif CLI pattern.
  - `cli/` — command structure

### P3-D: Streaming UI

- [ ] **38. Streaming Event Protocol UI** — Real-time agent thinking in dashboard: words appear as generated, tool calls visible in real-time, progress percentage. Replace 45s loading spinners.
  - `src/components/agents/AgentStreamView.tsx`

---

## 🔵 PRIORITY 4: ADVANCED FEATURES (Post-Production)

### P4-A: Advanced Agent Intelligence

- [ ] **39. Dynamic Agent Swarms** — Agents auto-form teams based on task. If task needs legal+finance, those 2 agents self-assemble. No hardcoded pipelines. (Top 5 Must-Have #1)
  - `server/agents/advanced/swarms.ts`

- [ ] **40. Agent Debate Engine** — Two agents given same task but different models/prompts → debate answers → third judge agent picks winner. 30% more accurate. (Top 5 #3)
  - `server/agents/advanced/debate.ts`

- [ ] **41. Progressive Autonomy** — New agent starts L1 (every tool use requires approval). After 100 successful runs → auto-promotes to L5 (full autonomy). (Top 5 #4). Wire existing trust system (#11) to agent runtime.
  - `server/agents/advanced/progressive-autonomy.ts`

- [ ] **42. Agent Dev Mode** — Step-through debugging for agents. Pause mid-loop, inspect LLM response, override tool result, resume. Like Chrome DevTools for agents. (Top 5 #5)
  - `server/agents/advanced/dev-mode.ts`

### P4-B: Agent Learning & Adaptation

- [ ] **43. Cross-Session Learning** — Agent A learns a trick in session 1. Agent B benefits from it in session 2. Shared learning between agents.
  - `server/agents/advanced/cross-session-learning.ts`

- [ ] **44. Agent Health Score** — Each agent tracks success rate, latency, cost. Underperformers auto-replaced by backup agents.
  - `server/agents/advanced/health-score.ts`

- [ ] **45. Automatic Tool Discovery** — Agent scans available APIs (OpenAPI spec) and auto-creates tool definitions. Currently tools are hand-written.
  - `server/agents/advanced/tool-discovery.ts`

- [ ] **46. Agentic Caching** — Cache tool results + LLM responses by semantic similarity. If agent asks "what's revenue?" and another asked same thing 5min ago → serve cached answer. Saves 80% API costs.
  - `server/agents/advanced/agentic-cache.ts`

### P4-C: Advanced Orchestration

- [ ] **47. Agent Bus** — Publish/subscribe bus where agents broadcast "I need data on X" and other agents respond. Not just subagent spawning, but agent-to-agent marketplace of requests.
  - `server/agents/advanced/agent-bus.ts`

- [ ] **48. Cross-Framework Bridge** — One manager that delegates to agents from different frameworks (Agno + CrewAI + AutoGen) in the same pipeline.
  - `server/agents/advanced/cross-framework-bridge.ts`

- [ ] **49. Tool Composition** — Chain tools into meta-tools. "Research_and_report" = search + read + summarize + write, all as ONE tool the LLM calls once.
  - `server/agents/advanced/tool-composition.ts`

- [ ] **50. Parallel Tool Execution** — Execute multiple tools simultaneously instead of sequentially.
  - `server/agents/advanced/parallel-tools.ts`

### P4-D: Ops & Infrastructure

- [ ] **51. Cost-Aware Scheduling** — Route tasks to cheapest available model/sandbox based on token count.
  - `server/agents/advanced/cost-aware-scheduler.ts`

- [ ] **52. Agent Blueprint Marketplace** — Share agent blueprints across sandboxes with version pinning.
  - `server/agents/advanced/blueprint-marketplace.ts`

- [ ] **53. Distributed Agent Mesh** — Agent runs across multiple machines. One runs ReAct loop, another runs embeddings, another runs tools. WebSocket communication.
  - `server/agents/advanced/distributed-mesh.ts`

- [ ] **54. Agent Version Control** — Every agent prompt change is versioned. Rollback to "2 hours ago when it worked perfectly" with one command.
  - `server/agents/advanced/version-control.ts`

---

## 📊 SUMMARY

| Priority | Tier | Items | Status | When |
|----------|------|-------|--------|------|
| 🔴 **P0** | **Agent Runtime** | **6** | **🔥 ACTIVE BUILD** | **Now** |
| 🟡 P1 | Orchestration + Context | 16 | ⏸ Deferred | After Trial |
| 🟠 P2 | Security + Manifests | 10 | ⏸ Deferred | After Trial |
| 🟢 P3 | Plugins + Blueprint + CLI | 6 | ⏸ Deferred | After Trial |
| 🔵 P4 | Advanced Features | 16 | ⏸ Deferred | After Trial |
| **Total** | | **54** | **P0 active, rest deferred** | **Now → Trial → Resume** |

---

## 🎯 BUILD RULES

1. **Build one item at a time.** Never skip ahead. Each must be approved before next.
2. **Each item = tests + working code + integration.** No half-built features.
3. **Reference implementations exist** in `ai-agents-reference/` — copy patterns, not code. Adapt to TypeScript + AethOS architecture.
4. **Every agent runtime component must use existing infrastructure.** CommBus, Memory, MCP, Policy, Events are already built — wire them up.
5. **Error handling is not optional.** Every component must handle: missing config, API failure, timeout, bad data, concurrent access.

---

> **"Our project is a car with a perfect body, wheels, and dashboard — but no engine under the hood. These 54 items are the engine, transmission, and fuel system. Build P0 first, then trial, then the rest."**
