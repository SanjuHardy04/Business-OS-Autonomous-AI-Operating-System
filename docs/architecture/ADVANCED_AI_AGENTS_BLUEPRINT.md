# ADVANCED AI AGENTS BLUEPRINT
## What I Learned From 7 Repos + How to Build Real AI Agents

---

# PART 1: BOSS'S DOUBT ANSWERED FIRST

**"Are we building agents correctly?"**

After reading all 7 repos and our own codebase:

**No. But we can fix it.**

Our project has:
- Amazing infrastructure (MCP, memory, CommBus, observability, policy, cost control)
- Zero agent runtime (the 38 agents on dashboard are fake - static JSON with hardcoded logs and setTimeout simulations)

The 7 repos taught me what "real" agents look like. This blueprint shows exactly how to build them.

---

# PART 2: WHAT EACH REPO TAUGHT ME (ELI5)

## 1. Advanced-AI-Agents (fiv3fingers)
**What it is:** A collection of 15+ ready-to-run agents across 4 frameworks (Agno, CrewAI, Google ADK, AutoGen)
**What I learned:** How different frameworks solve the SAME problem differently. Single-agent for simple tasks, multi-agent teams for complex workflows, self-evolving agents for optimization.
**Key lesson:** There is no "one true framework" - pick the pattern that matches the problem.

## 2. ai-agents-for-beginners (Microsoft)
**What it is:** 18 lessons teaching agent fundamentals using Microsoft Agent Framework
**What I learned:** The 6 core design patterns every agent system needs:
1. Tool Use (agents call external functions)
2. Agentic RAG (agents search + synthesize)
3. Planning (agents break tasks into steps)
4. Multi-Agent (agents delegate to each other)
5. Metacognition (agents reflect on their own thinking)
6. Trustworthy AI (safety guards, human oversight)

## 3. how-to-build-ai-agent (proflead)
**What it is:** Simple tutorial building a content assistant with Google ADK
**What I learned:** An agent can be as simple as: LLM + function tools + sequential pipeline. The Google ADK pattern of LlmAgent + SequentialAgent is clean and production-ready.

## 4. ai-agents-from-scratch (pguso) ⭐ 4.4k stars
**What it is:** Building agents from ZERO - no frameworks, just node-llama-cpp
**What I learned:** This is the MOST IMPORTANT repo for understanding. It teaches agents as:
- Step 1: Raw LLM call (input → output)
- Step 2: System prompts (specialize behavior)
- Step 3: Tool/function calling (LLM decides to call external code)
- Step 4: Memory (persist state across turns)
- Step 5: ReAct pattern (Reason → Act → Observe → Repeat)
- Step 6: Advanced reasoning (Tree of Thought, Graph of Thought, Chain of Thought)
- Step 7: Error handling, tool routing with embeddings

**Core formula:** `AI Agent = LLM + System Prompt + Tools + Memory + Reasoning Pattern`

## 5. NemoClaw (NVIDIA) 
**What it is:** Enterprise agent orchestration platform - CLI tool for deploying/managing AI agents in OpenShell sandboxes
**What I learned:** Production-grade agent management needs:
- Agent manifests (YAML definitions for each agent)
- Security redaction (credentials never leaked)
- SSRF prevention (DNS pinning, private IP blocking)
- Sandbox isolation (Docker/OpenShell)
- Blueprint deployment (agent = blueprint with lifecycle)
- Health probes, smoke tests, version enforcement
- OTel-based observability

## 6. hermes-agent (NousResearch) 
**What it is:** Full-featured AI agent framework with CLIs, gateways, 96+ tools, MCP, subagents
**What I learned:** A real production agent needs:
- **Agent class** (~6000 lines) with run loop, tool orchestration, streaming callbacks
- **Tool registry** (96+ tool implementations - file_ops, web, browser, MCP, terminal)
- **Provider system** (Anthropic, OpenAI, Bedrock, Gemini, Codex - all pluggable)
- **Memory providers** (plug-and-play: one active at a time)
- **Context compression** (prevent token overflow)
- **Subagent delegation** (spawn child agents with blocked tools, depth limits)
- **MoA** (Mixture of Agents - multiple reference models vote on output)
- **Gateway** (Telegram, Discord, Slack, etc.)
- **Error recovery** (Unicode errors, credential refresh, fallback chains)

## 7. openclaw (openclaw) 
**What it is:** Full multi-channel AI gateway + agent runtime (24K files, 200+ packages)
**What I learned:** The most complete architecture I've seen:
- **Agent class** with streaming event protocol (AssistantMessageEvent)
- **Agent loop** (while true: stream LLM → execute tools → check queues → repeat)
- **Subagent system** with spawning, depth limits, orphan recovery, steering messages
- **Tool descriptor system** (declare tools, evaluate availability, build plan)
- **LLM streaming protocol** normalized across all providers
- **Context engine** (assemble → maintain → compact)
- **Memory plugins** (active-memory, memory-wiki, memory-core with SQLite)
- **Plugin SDK** (156 bundled plugins for providers, channels, tools)
- **Session management** (SQLite, lifecycle, transcripts)
- **Policy-driven security** (allowlists, sandbox, auth profiles)

---

# PART 3: HOW AI AGENTS REALLY WORK (ELI5)

## The Core Loop (Agent Runtime)

Imagine an agent as a very diligent intern who:

```
1. BOSS gives task     → "Research competitors and write a report"
2. INTERN thinks       → "I need to search the web, read some pages, organize findings"
3. INTERN picks tool   → "I'll use the web_search tool"
4. INTERN uses tool    → Searches web, gets results
5. INTERN reads result → "Hmm, these are useful"
6. INTERN thinks again → "Now I need to read these 3 pages in detail"
7. INTERN uses tool    → Reads pages one by one
8. INTERN thinks again → "I have enough info, time to write"
9. INTERN writes       → Creates the report
10. INTERN reports back → "Here's your report, Boss"
```

In code, this is:
```
while (task_not_complete) {
    // Step 1: LLM thinks and decides
    response = llm.generate(system_prompt + conversation_history + tool_descriptions)
    
    // Step 2: Parse what LLM wants to do
    if (response.has_tool_call) {
        result = execute_tool(response.tool_name, response.tool_args)
        add_to_history(result)  // LLM sees the result next time
    } else if (response.has_text_answer) {
        return response.text   // Task complete!
    }
}
```

## The AGENT FORMULA

```
AI Agent = LLM + System Prompt + Tools + Memory + Reasoning Pattern

   LLM    = The brain (GPT-4, Claude, Gemini, local Llama)
   Prompt = Identity & rules ("You are a financial analyst who...")
   Tools  = Hands (web search, calculator, database, file system)
   Memory = Long-term storage (what happened before)
   Pattern = How it thinks (ReAct, Plan-then-Act, Tree of Thought)
```

## The 5 Levels of Agent Sophistication

| Level | Name | What It Can Do |
|-------|------|----------------|
| 1 | **Simple Responder** | LLM + system prompt. Answer questions. No tools. |
| 2 | **Tool User** | Level 1 + can call tools when needed. "Search web for X." |
| 3 | **Memory Agent** | Level 2 + remembers past conversations. "Last week you asked about Y." |
| 4 | **ReAct Agent** | Level 3 + iterative reasoning. "Think → Act → Observe → Repeat until done." |
| 5 | **Multi-Agent System** | Multiple Level 4 agents working together with a manager. |

---

# PART 4: COMPLETE ARCHITECTURE FOR ADVANCED AI AGENTS

## Layer 1: LLM Provider Layer

```typescript
interface AIProvider {
  name: string;
  generate(msgs, tools?, options?): Promise<StreamEvent[]>;
  // Returns stream of events: text_delta, tool_call, thinking_delta, error
}

// Concrete implementations:
class AnthropicProvider implements AIProvider { ... }
class OpenAIProvider implements AIProvider { ... }
class GoogleProvider implements AIProvider { ... }
class OllamaProvider implements AIProvider { ... }
```

**Streaming protocol** (from openclaw/hermes):
```typescript
type StreamEvent = 
  | { type: 'start' }
  | { type: 'text_delta'; text: string }
  | { type: 'thinking_delta'; text: string }
  | { type: 'tool_call'; name: string; args: object; id: string }
  | { type: 'tool_result'; id: string; result: any }
  | { type: 'error'; message: string }
  | { type: 'done'; usage?: TokenUsage }
```

## Layer 2: Agent Core Runtime

```typescript
class Agent {
  private history: Message[]
  private state: AgentState
  
  async run(task: string): Promise<AgentResult> {
    while (!this.isDone()) {
      // 1. Build context (system prompt + history + tool descriptions)
      const context = this.buildContext()
      
      // 2. Stream LLM response
      for await (const event of this.provider.generate(context, this.tools)) {
        if (event.type === 'text_delta') this.emit('text', event.text)
        if (event.type === 'tool_call') {
          // 3. Execute tool
          const result = await this.executeTool(event.name, event.args)
          // 4. Feed result back
          this.history.push({ role: 'tool', id: event.id, result })
        }
      }
    }
    return this.finalResult()
  }
}
```

## Layer 3: Tool System

```typescript
interface Tool {
  name: string
  description: string
  parameters: JSONSchema  // What args does it need?
  execute(args, signal): Promise<ToolResult>
  beforeCall?: (ctx) => { block?: boolean }
  afterCall?: (ctx) => { override?: ToolResult }
}

// Tool registry (from hermes-agent):
class ToolRegistry {
  register(tool: Tool): void
  getDefinitions(): ToolDefinition[]  // For LLM to see
  execute(name, args): Promise<ToolResult>
}
```

## Layer 4: Multi-Agent Orchestration

```typescript
// Pattern 1: Sequential (from Advanced-AI-Agents)
class SequentialPipeline {
  agents: Agent[]
  async run(task: string) {
    let result = task
    for (const agent of this.agents) {
      result = await agent.run(result)
    }
    return result
  }
}

// Pattern 2: Manager-Worker (from openclaw)
class ManagerAgent {
  workers: Agent[]
  async run(task: string) {
    // 1. Decompose task
    const subtasks = await this.plan(task)
    // 2. Delegate to workers
    const results = await Promise.all(
      subtasks.map(s => this.spawnWorker(s))
    )
    // 3. Synthesize results
    return this.synthesize(results)
  }
}

// Pattern 3: Swarm (from hermes-agent MoA)
class Swarm {
  agents: Agent[]
  async run(task: string) {
    // All agents work independently
    const results = await Promise.all(
      this.agents.map(a => a.run(task))
    )
    // Synthesizer merges all outputs
    return this.synthesizer.synthesize(results)
  }
}
```

## Layer 5: Memory System

```typescript
interface MemoryProvider {
  // From hermes-agent
  initialize(): Promise<void>
  prefetch(context: string): Promise<MemoryResult[]>
  syncTurn(turn: ConversationTurn): Promise<void>
  getToolSchemas(): ToolDefinition[]
}

// Types (from openclaw):
// - Working memory: current conversation (in-memory)
// - Episodic memory: past conversations (SQLite)
// - Semantic memory: learned facts and patterns (vector DB)
// - Procedural memory: how to do things (tool skills)
```

## Layer 6: Security & Governance

```typescript
// From NemoClaw:
- SSRF prevention (DNS pinning, private IP blocking)
- Credential redaction (regex patterns for all providers)
- Tool allowlists/denylists
- Sandbox isolation (Docker/OpenShell)

// From openclaw:
- Before_tool_call hooks (can block execution)
- Auth profile rotation with failover
- Secret scanning on memory writes
- Path traversal prevention
```

---

# PART 5: WHAT WE NEED TO BUILD

## Priority Order (Critical Path)

### 🔴 PRIORITY 1: Agent Runtime (THE CORE)
**What:** `class Agent` with the run loop
**Where:** `server/agents/agent-runtime.ts`
**From:** openclaw's agent-loop.ts pattern + hermes-agent's AIAgent class
**Why:** Without this, NOTHING works. All infrastructure is useless.

```typescript
class AgentRuntime {
  constructor(
    private provider: AIProvider,
    private tools: ToolRegistry,
    private memory: MemoryProvider
  ) {}
  
  async runTask(task: Task): Promise<TaskResult> {
    // The agent loop from openclaw (1128 lines)
    // + tool execution from hermes (96+ tool patterns)
    // + streaming from both
    while (!done) {
      const response = await this.provider.generate(
        this.buildContext(task),
        this.tools.getDefinitions()
      )
      for (const event of response) {
        if (event.type === 'tool_call') {
          const result = await this.tools.execute(event.name, event.args)
          task.addResult(event.id, result)
        }
      }
    }
  }
}
```

### 🔴 PRIORITY 2: Streaming AI Provider
**What:** Change from `Promise<AIResponse>` to `AsyncIterable<StreamEvent>`
**Where:** `server/ai/providers/`
**From:** openclaw's llm-core streaming protocol
**Why:** Users need real-time feedback. No one waits 30s for full responses.

### 🔴 PRIORITY 3: Tool-Use Protocol
**What:** LLM generates tool calls → system executes → feeds back to LLM
**Where:** `server/tools/protocol.ts`
**From:** hermes-agent's model_tools.ts + Advanced-AI-Agents ReAct pattern
**Why:** This is what makes an agent an agent (vs a chatbot).

### 🔴 PRIORITY 4: Wire Up Existing Systems
**What:** Make agents actually use the CommBus, Memory, MCP tools
**Where:** Everywhere
**Why:** The infrastructure is built. Agents just need to call it.

### 🟡 PRIORITY 5: Multi-Agent Orchestration
**What:** Manager-worker delegation, sequential pipelines, swarms
**From:** Advanced-AI-Agents (CrewAI patterns) + openclaw (subagent system)
**Why:** Complex tasks need multiple specialized agents.

### 🟢 PRIORITY 6: Production Hardening
**What:** Auth profiles, sandbox isolation, credential rotation, error recovery
**From:** NemoClaw (security) + hermes-agent (error recovery)
**Why:** Before going to production.

---

# PART 6: THE SIMPLEST WORKING AGENT (For a 15-Year-Old to Understand)

```javascript
// This is the minimum code for a real agent

async function agentRun(task, tools) {
  const history = [{ role: 'user', content: task }]
  
  while (true) {
    // 1. Ask the LLM what to do
    const response = await callLLM(history, tools)
    
    // 2. If LLM wants to use a tool, do it
    if (response.toolCall) {
      const result = await tools[response.toolCall.name](response.toolCall.args)
      history.push({ role: 'tool', result })
      continue  // Go back to step 1
    }
    
    // 3. If LLM gives final answer, return it
    return response.text
  }
}
```

That's it. Everything else (memory, streaming, multi-agent, error handling) is built on top of this 20-line core.

---

# PART 7: FILES IN ai-agents-reference/ FOLDER

```
ai-agents-reference/
├── NemoClaw/     ← NVIDIA's enterprise agent orchestration
│   ├── src/      → TypeScript CLI, manifests, security, adapters
│   ├── agents/   → Manifest YAMLs for openclaw, hermes, dcode
│   ├── nemoclaw/ → Plugin system with blueprint runner + SSRF prevention
│   └── schemas/  → JSON schemas for all configs
│
├── hermes-agent/ ← NousResearch's full agent framework
│   ├── run_agent.py       → AIAgent class (~6000 lines) ⭐ KEY FILE
│   ├── agent/             → Init, conversation loop, context compression
│   ├── tools/             → 96+ tool implementations
│   ├── tools/registry.py  → Central tool registry (801 lines) ⭐ 
│   ├── providers/         → Provider profiles + discovery
│   ├── gateway/           → Telegram, Discord, Slack integration
│   ├── cli.py             → CLI orchestrator (~11K lines)
│   └── tests/             → ~17K tests across 900 files
│
└── openclaw/     ← Full multi-channel AI gateway + agent runtime
    ├── packages/agent-core/src/agent.ts      → Agent class (612 lines) ⭐
    ├── packages/agent-core/src/agent-loop.ts → Agent loop (1128 lines) ⭐
    ├── packages/llm-core/src/types.ts        → LLM streaming protocol (677 lines)
    ├── src/agents/embedded-agent-runner/     → Production agent runner (5092 lines)
    ├── src/agents/subagent-spawn.ts          → Subagent spawning (1744 lines)
    ├── src/tools/                            → Descriptor-driven tool system
    ├── src/context-engine/                   → Pluggable context management
    ├── extensions/                           → 156 bundled plugins
    └── src/memory/                           → SQLite-backed memory system
```

---

# PART 8: CONCLUSION

**What I now understand about building advanced AI agents:**

1. The core is simple (~20 lines): LLM → tool call → execute → feed back → repeat
2. Everything else (memory, streaming, multi-agent, governance) is bolt-on
3. Our project has ALL the bolt-ons perfectly built
4. We are MISSING the core agent runtime
5. We have 3 reference repos locally to copy patterns from
6. The fix is straightforward: build AgentRuntime class + streaming provider + tool-use protocol

**Estimated build time for a working agent runtime:**
- Agent class + loop: 3-5 days
- Streaming providers: 2-3 days
- Tool-use protocol integration: 2-3 days
- Wire up existing infrastructure: 2-3 days
- **Total: ~2 weeks for a working prototype**

---

*Blueprint generated from analysis of 7 repos: Advanced-AI-Agents, ai-agents-for-beginners, how-to-build-ai-agent, ai-agents-from-scratch, NemoClaw, hermes-agent, openclaw*
