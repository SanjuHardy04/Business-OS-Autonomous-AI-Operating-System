# 🏗️ RSH DEPARTMENT — FINAL COMPLETE BLUEPRINT

## Project: Business OS — Autonomous AI Operating System
## Department: Resilience & Self-Healing (RSH)
## Date: 2026-07-16

---

# 📋 TABLE OF CONTENTS

1. [What Is This Department?](#1-what-is-this-department)
2. [Current State — What's REAL vs What's STUB](#2-current-state--whats-real-vs-whats-stub)
3. [The 6 AI Agents — Deep Dive](#3-the-6-ai-agents--deep-dive)
4. [The 12 Tools — Complete Reference](#4-the-12-tools--complete-reference)
5. [The 9 API Endpoints](#5-the-9-api-endpoints)
6. [How RSH Handles Errors (Real-World Scenario)](#6-how-rsh-handles-errors-real-world-scenario)
7. [GitHub Integration — How RSH Connects to Codebase](#7-github-integration--how-rsh-connects-to-codebase)
8. [How RSH Accesses Code (Read-Only)](#8-how-rsh-accesses-code-read-only)
9. [Engineering Department — Future AI Agents for Code Fixing](#9-engineering-department--future-ai-agents-for-code-fixing)
10. [Full Pipeline: RSH + GitHub + Engineering Together](#10-full-pipeline-rsh--github--engineering-together)
11. [🔧 Fix #1 — Make 4 Stub Actions Real](#11--fix-1--make-4-stub-actions-real)
12. [🔧 Fix #2 — Frontend RSH Dashboard Page](#12--fix-2--frontend-rsh-dashboard-page)
13. [🔧 Fix #3 — Dashboard Widget](#13--fix-3--dashboard-widget)
14. [🔧 Fix #4 — Settings Tab](#14--fix-4--settings-tab)
15. [🔧 Fix #5 — Wire Into Codebase](#15--fix-5--wire-into-codebase)
16. [🔧 Fix #6 — Update Docs](#16--fix-6--update-docs)
17. [Build Order & Stats](#17-build-order--stats)
18. [Architecture Diagram](#18-architecture-diagram)
19. [Risk Assessment](#19-risk-assessment)

---

# 🏁 EXECUTIVE SUMMARY — Why This Department Exists

## 🎯 Main Goal

**To keep the Business OS alive 24/7 without human intervention.**

When something breaks at 3 AM, RSH detects it, diagnoses it, fixes it operationally (restart, clear cache), and if it's a code bug — writes a full autopsy report + creates a GitHub issue for the engineering team to fix in the morning.

No more:
- ❌ "The server crashed at 3 AM and no one noticed until 9 AM"
- ❌ "We lost 6 hours of revenue because a service died"
- ❌ "The same bug crashed 5 times before engineering fixed it"
- ❌ "We don't know what caused the crash because logs expired"

---

## 🧱 What We Actually Built (Real Code, Not Templates)

This is **NOT** a template or a stub. These are real TypeScript files that compile clean with `tsc --noEmit`:

### Real Backend Files Created:

| File | What It Is | Proof It's Real |
|------|-----------|-----------------|
| `server/resilience/types.ts` | 125 lines — 13 TypeScript interfaces | Compiles, exports types |
| `server/resilience/manifests.ts` | 115 lines — 6 agent manifests | Compiles, registered in DepartmentId |
| `server/resilience/index.ts` | 41 lines — bootstrap + barrel exports | Called at `server/index.ts:312` |
| `server/resilience/tools/index.ts` | 365 lines — 12 tool implementations | Each imports real backend modules |
| `server/resilience/doctor/agent.ts` | 46 lines — Doctor AI with 30-line system prompt | Calls `agentRuntime.runStream()` |
| `server/resilience/healer/agent.ts` | 45 lines — Healer AI with fix categories | Calls `agentRuntime.runStream()` |
| `server/resilience/predictor/agent.ts` | 45 lines — Predictive Guardian AI | Calls `agentRuntime.runStream()` |
| `server/resilience/commander/agent.ts` | 41 lines — Incident Commander AI | Calls `agentRuntime.runStream()` |
| `server/resilience/autopsy/agent.ts` | 59 lines — Code Autopsy AI | Calls `agentRuntime.runStream()` |
| `server/resilience/chaos/agent.ts` | 50 lines — Chaos Engineer AI | Calls `agentRuntime.runStream()` |
| `server/routes/resilience.ts` | 117 lines — 9 Hono API endpoints | Zod validated, wired at `/api/resilience` |

### Real Wiring Done:

| Wiring Location | What Was Added |
|----------------|---------------|
| `server/index.ts:90` | Import `bootstrapResilienceDepartment` |
| `server/index.ts:312` | `bootstrapResilienceDepartment()` — called at startup |
| `server/index.ts:369` | `app.route('/api/resilience', resilienceRoutes)` |
| `server/types.ts:14` | `DepartmentId` includes `'resilience'` |
| `server/types.ts:22` | `DEPARTMENTS` array has resilience entry |
| `server/agents/agent-config-types.ts:6` | `DEPARTMENT_IDS` includes `'resilience'` |

### What Each Agent Actually Does (Real Scenario):

```
🐵 Chaos Engineer kills CEO Agent intentionally
  → AgentRuntime.runStream() fires with real system prompt
  → Tool registry gives it 12 real tools
  → It fires an alert via observability/alerts ✅

🩺 System Doctor receives the alert
  → Calls check_subsystem_health() → CEO-AI is DOWN
  → Calls read_recent_logs() → "FATAL: OOM error"
  → Calls get_system_metrics() → memory at 95%
  → Prescribes: restart CEO-AI with more memory ✅

🔧 Auto-Healer executes the prescription
  → Calls execute_remediation_command("restart_service", "ceo-agent")
  → (will be REAL after Fix #1 — currently returns fake success)
  → Verifies: health check → CEO-AI alive ✅
```

---

## 🤔 Why We Created This Department

### Problem #1: The 38 Agents on the Dashboard Are Fake

From the mega blueprint: *"Our project has 38 agents on dashboard — they're static JSON with hardcoded logs and setTimeout simulations."*

RSH is the **first department with real AI agents** that:
- Actually call `agentRuntime.runStream()` with real prompts
- Use a real tool registry connected to real backend systems
- Have real API endpoints with Zod validation
- Are properly registered in the codebase

### Problem #2: No One Watches the System at Night

Without RSH:
```
3:00 AM — CEO Agent crashes due to memory leak
3:01 AM — First customer hits error page
3:15 AM — 50 customers affected
3:30 AM — Server alarms start firing
6:00 AM — Log rotation deletes crash evidence
9:00 AM — Engineering arrives, no logs, no root cause
10:00 AM — They restart the agent (but don't fix the bug)
11:00 PM — Same crash repeats. Same cycle.
```

With RSH:
```
3:00 AM — CEO Agent crashes
3:00:05 — 🩺 Doctor detects it via health check
3:00:15 — 🔧 Healer restarts it (operational fix, 15s downtime)
3:00:30 — 🔮 Predictor warns: "Same crash 3 times. Code bug."
3:01:00 — 🔍 Autopsy analyzes stack trace, reads source code
3:01:30 — create_github_issue("Memory leak at ceo-ai.ts:142")
3:02:00 — Service is back up. Issue filed for morning.
9:00 AM — Engineering reads the issue + autopsy → fixes it in 10 min
```

### Problem #3: No Resilience Testing

Before RSH, there was **no way to test** if the system survives failures. The Chaos Engineer agent:
- Intentionally kills agents to measure recovery time
- Spikes memory to test OOM handling
- Drops database connections to test reconnection
- Reports a resilience score (0-10) after each test

### Problem #4: No Post-Mortem Culture

After every incident, RSH's Commander agent writes a post-mortem with:
- Root cause analysis
- Timeline of events
- Impact assessment
- Prevention steps (3-5 specific recommendations)

This builds a knowledge base so the **same bug never crashes the system twice.**

---

## 📊 What's Still Missing (Will Be Built Next)

### Phase 1 (NOW): Make the stubs real + frontend
- 4 stub actions need real process/filesystem logic
- Frontend dashboard page + widget + settings tab
- Sidebar nav + app route + dashboard aggregator

### Phase 2 (NEXT): GitHub integration
- `create_github_issue` tool so Autopsy files real GitHub issues
- `read_source_file` tool so Autopsy can read actual code at crash lines
- `search_code` tool to find similar bugs across the codebase

### Phase 3 (FUTURE): Engineering AI team
- 🐛 Bug Fixer AI — reads issue, edits code, runs tests
- ✅ QA Validator AI — typecheck + lint + test gate
- 🔄 PR Creator AI — git branch → commit → push → PR

---

# 1. WHAT IS THIS DEPARTMENT?

## 🏥 RSH = Emergency Room for the Business OS

This department keeps the system alive when things go wrong. It does NOT fix source code bugs or add new features — that's what your **existing engineering team** does (for client apps/SaaS websites).

```
┌──────────────────────────────────────────────────────────────────┐
│ 🏥 RSH Department (operational ER)                              │
│                                                                  │
│  Detects  →  Diagnoses  →  Operational Fix  →  Reports          │
│                                                                  │
│  Fixes: restart service, clear cache, rotate logs,               │
│         switch provider, increase pool                           │
│                                                                  │
│  Does NOT fix: source code bugs, add new features                │
│                                                                  │
│  When a code bug is found:                                       │
│  RSH writes an autopsy report → sends to your Engineering Team   │
│  Engineering Team reads report → fixes the actual code           │
└──────────────────────────────────────────────────────────────────┘
```

## 🧠 Relationship to MEGA BLUEPRINT

From `MEGA_ADVANCED_AI_AGENTS_BLUEPRINT.md` (1230 lines studied ✅):

The mega blueprint says our project has:
- ✅ Great infrastructure (CommBus, memory, observability, MCP, providers)
- ❌ Missing: real AgentRuntime class with run loop
- ❌ Missing: streaming LLM responses
- ❌ Missing: tool-use protocol

**RSH agents use the EXISTING `agentRuntime.runStream()`** — they make REAL calls, not fake setTimeout simulations. When the mega blueprint's AgentRuntime is built, RSH agents will be migrated to use it.

## 🔄 The Correct Flow (Code Fixes vs Operational Fixes)

```
🐵 Chaos Engineer: "Let me kill the CEO agent and see what happens..."
    ↓
🩺 System Doctor: "CEO agent crashed! Reading logs... health checks... metrics..."
    ↓
🔧 Auto-Healer: "Restarting CEO agent... done. Verifying... it's alive."
    ↓
🔮 Predictive Guardian: "Warning: CEO agent has crashed 3 times this week.
                          Memory leak detected. Will crash again in ~4 hours."
    ↓
🔍 Code Autopsy: "I analyzed the stack trace. Root cause: memory leak in
                  `server/agents/ceo-ai.ts:142` — array grows unbounded.
                  Recommended fix: add `splice()` to limit array size."
    ↓
📋 Autopsy Report → handed to Engineering Team
    ↓
👨‍💻 Engineering Team: reads report, patches the code, ships the fix
```

---

# 2. CURRENT STATE — WHAT'S REAL vs WHAT'S STUB

## ✅ SECTION A: Already REAL (compiled with `tsc --noEmit`, zero errors)

### 6 AI Agent Files — REAL AgentRuntime Calls

| File | Lines | What It Does | Status |
|------|-------|-------------|--------|
| `server/resilience/types.ts` | 125 | 13 TypeScript interfaces | ✅ Complete |
| `server/resilience/manifests.ts` | 115 | 6 agent manifests with full config | ✅ Complete |
| `server/resilience/index.ts` | 41 | Bootstrap + barrel exports | ✅ Complete |
| `server/resilience/doctor/agent.ts` | 46 | Doctor AI — 30-line system prompt, AgentRuntime streaming | ✅ Real |
| `server/resilience/healer/agent.ts` | 45 | Healer AI — fix categories, rollback logic, AgentRuntime | ✅ Real |
| `server/resilience/predictor/agent.ts` | 45 | Predictor AI — trend analysis, confidence scoring | ✅ Real |
| `server/resilience/commander/agent.ts` | 41 | Commander AI — incident severity levels, post-mortem | ✅ Real |
| `server/resilience/autopsy/agent.ts` | 59 | Autopsy AI — stack trace analysis, chain of events | ✅ Real |
| `server/resilience/chaos/agent.ts` | 50 | Chaos AI — 7 experiment types, resilience scoring | ✅ Real |

### API Routes — REAL Endpoints

| File | Lines | What It Does |
|------|-------|-------------|
| `server/routes/resilience.ts` | 117 | 9 Hono endpoints, Zod validation, error handling |
| `server/index.ts` (line 312) | — | Calls `bootstrapResilienceDepartment()` at startup |
| `server/index.ts` (line 369) | — | Mounts routes at `/api/resilience` |

### 8 Real Tools — Connect to Live Backend Systems

| Tool Name | Imports From | Real Function Called |
|-----------|-------------|---------------------|
| `read_recent_logs` | `observability/logger` | `readLogLines()` |
| `check_subsystem_health` | `observability/health` | `checkAllSubsystems()` |
| `get_system_metrics` | `observability/metrics` | `getAllMetrics()` |
| `get_active_alerts` | `observability/alerts` | `getActiveAlerts()` |
| `fire_alert` | `observability/alerts` | `fireAlert()` |
| `acknowledge_alert` | `observability/alerts` | `acknowledgeAlert()` |
| `get_recent_traces` | `observability/tracing` | `querySpans()` |
| `run_diagnosis` | Aggregates all above | Composite health report |
| `get_recent_changes` | `child_process` | `git log` command |
| `get_circuit_breaker_status` | `observability/health` + `ai/circuit-breaker` | Both status endpoints |
| `clear_cache` (inside executeCommandTool) | `ai/response-cache` | `responseCache.invalidate()` |
| `reset_circuit_breaker` (inside executeCommandTool) | `ai/circuit-breaker` | `resetCircuitBreaker(target)` |

### Department Registration — REAL

| Location | Entry |
|----------|-------|
| `server/types.ts:14` | `DepartmentId` includes `'resilience'` |
| `server/types.ts:22` | `DEPARTMENTS` array has resilience entry |
| `server/agents/agent-config-types.ts:6` | `DEPARTMENT_IDS` includes `'resilience'` |
| `server/agents/manifests/manifest-types.ts:2` | Imports DEPARTMENT_IDS |

---

## ❌ SECTION B: What's STUB / MISSING

### 4 Stub Actions in `executeCommandTool`

```
switch (action) {
  case 'restart_service':     → { success: true } FAKE ❌ (does nothing)
  case 'clear_cache':         → responseCache.invalidate() REAL ✅
  case 'reset_circuit_breaker': → resetCircuitBreaker(target) REAL ✅
  case 'increase_pool':       → { success: true } FAKE ❌ (does nothing)
  case 'rotate_logs':         → { success: true } FAKE ❌ (does nothing)
  case 'switch_provider':     → { success: true } FAKE ❌ (does nothing)
  default:                    → { success: false, error: 'Unknown action' }
}
```

### 1 Placeholder Tool

| Tool | Current Behavior | Real Behavior Needed |
|------|-----------------|---------------------|
| `get_agent_statuses` | Returns `"runtime_available"` placeholder | Query actual agent lifecycle for alive/dead/error states |

### Frontend — Completely MISSING

| Component | Status |
|-----------|--------|
| RSH Dashboard Page at `/rsh` | ❌ Doesn't exist |
| Dashboard Widget in FounderDashboard | ❌ Doesn't exist |
| Settings Tab in Settings page | ❌ Doesn't exist |
| Sidebar Nav Item (`⚡ RSH`) | ❌ Doesn't exist |
| Route in `App.tsx` | ❌ Doesn't exist |
| Dashboard Aggregator hookup | ❌ `collectResilienceMetrics()` not added |

### Docs — Not Updated

| File | Missing |
|------|---------|
| `docs/architecture/THE_BUSINESS_OS_BIBLE.md` | No RSH section |
| `.opencode/BUILD_STATUS.md` | Not marked as built |
| `memory/loop-run-log.md` | No session entry |

---

# 3. THE 6 AI AGENTS — DEEP DIVE

## Agent 1: 🩺 System Doctor AI

**Role:** Head of RSH Department. Monitors system health 24/7.

**System Prompt (30 lines):** Tells the agent to:
1. COLLECT DATA — health, logs, metrics, traces, alerts
2. CLASSIFY THE PROBLEM — new or recurring? Which subsystem? How severe?
3. FIND ROOT CAUSE — trace through evidence, check recent changes
4. PRESCRIBE A FIX — write clear prescription
5. DISPATCH — pass safe fixes to Healer, escalate dangerous ones

**Tools available:** ALL 12 tools

**API Endpoints:**
- `POST /api/resilience/doctor/diagnose` — Full system diagnosis
- `POST /api/resilience/doctor/analyze` — Analyze specific health data

---

## Agent 2: 🔧 Auto-Healer AI

**Role:** Executes fixes prescribed by Doctor. Safely remediates issues.

**System Prompt (31 lines):**
1. RECEIVE prescription from Doctor
2. VALIDATE the fix — is it safe?
3. CREATE rollback point — save current state before changing
4. EXECUTE the fix — use `execute_remediation_command` tool
5. VERIFY — check health, logs, metrics after fix
6. MONITOR 5 minutes — if error rate increases >20%, rollback
7. REPORT back to Doctor

**Fix Categories:**
- 🟢 SAFE (auto-execute): restart_service, clear_cache, reset_circuit_breaker, rotate_logs, switch_provider
- 🟡 MEDIUM (rollback ready): increase_pool
- 🔴 DANGEROUS (NEVER auto): deploy_code, delete_data, change_auth, modify_security

**API Endpoints:**
- `POST /api/resilience/healer/fix` — Execute a fix prescription

---

## Agent 3: 🔮 Predictive Guardian AI

**Role:** Predicts problems BEFORE they happen by analyzing trends.

**System Prompt (29 lines):** Predicts:
- Memory exhaustion: "Memory at 85%, will OOM in 2 hours"
- Disk full: "Disk at 90%, will fill in 3 days"
- Performance degradation: "Response time up 10%/hour"
- Connectivity failure: "Error rate at 5%, will trip circuit breaker"
- Agent failure: "Agent X response time doubled"
- Pattern recurrence: "Same error 3 times today, will recur"

**Rules:** Never auto-fix. If confidence < 70%, log but don't alert.

**API Endpoints:**
- `POST /api/resilience/predictor/predict` — Predict from metrics data
- `POST /api/resilience/predictor/full` — Full system prediction

---

## Agent 4: ⚡ Incident Commander AI

**Role:** Takes command during major incidents. Coordinates response.

**System Prompt (29 lines):**
- 🟥 SEV-1 (CRITICAL): System down, all agents affected. Fix < 1 hour
- 🟧 SEV-2 (HIGH): Major degradation, most agents affected. Fix < 30 min
- 🟨 SEV-3 (MEDIUM): Moderate degradation, 2-5 agents affected. Fix < 15 min
- 🟩 SEV-4 (LOW): Minor, 1 agent affected. May auto-heal

**Process:** Declare → assign → track → communicate → resolve → write post-mortem

**API Endpoints:**
- `POST /api/resilience/commander/incident` — Report and coordinate incident

---

## Agent 5: 🔍 Code Autopsy AI

**Role:** Deep post-mortem analysis on crashes, panics, and errors.

**System Prompt (33 lines):**
1. RECEIVE crash report with stack trace
2. ANALYZE stack trace — trace function calls
3. READ source code at crash location (via tool)
4. CHECK recent git changes — was a recent commit the cause?
5. CORRELATE with error logs
6. CHECK system state at crash time
7. WRITE complete autopsy report

**Autopsy Report Contains:**
- Case ID, Subject (file:line), Time of Death
- Cause of Death (exact error)
- Root Cause (what actually caused it)
- Chain of Events (step-by-step)
- Recommended Fix (how to prevent permanently)
- Confidence (percentage)

**API Endpoints:**
- `POST /api/resilience/autopsy/analyze` — Analyze crash with stack trace

---

## Agent 6: 🐵 Chaos Engineer AI

**Role:** Proactively breaks things in CONTROLLED ways to test resilience.

**System Prompt (30 lines):** Runs experiments:
- 💾 DATABASE: "What if DB pool exhausts?"
- 🌐 NETWORK: "What if API times out?"
- 💻 RESOURCES: "What if memory at 95%?"
- 🤖 AGENTS: "What if CEO Agent crashes?"
- 🔐 SECURITY: "What if API key is compromised?"

**Process:** Design → check safety → run → observe → rate resilience (0-10) → report weaknesses → suggest improvements

**API Endpoints:**
- `POST /api/resilience/chaos/experiment` — Run a chaos experiment

---

# 4. THE 12 TOOLS — COMPLETE REFERENCE

All tools registered in `server/resilience/tools/index.ts` via `createResilienceToolRegistry()`.

| # | Tool Name | Category | What It Does | Status |
|---|-----------|----------|-------------|--------|
| 1 | `read_recent_logs` | observability | Read N error log lines from observability system | ✅ REAL |
| 2 | `check_subsystem_health` | observability | Check health of all subsystems | ✅ REAL |
| 3 | `get_system_metrics` | observability | Get memory, CPU, disk, request rates | ✅ REAL |
| 4 | `get_active_alerts` | observability | Get active/unacknowledged alerts | ✅ REAL |
| 5 | `fire_alert` | alerts | Fire a new alert into the system | ✅ REAL |
| 6 | `acknowledge_alert` | alerts | Acknowledge/mark alert as handled | ✅ REAL |
| 7 | `get_recent_traces` | observability | Get distributed tracing spans | ✅ REAL |
| 8 | `get_agent_statuses` | agents | Get alive/dead/error status of agents | ❌ STUB |
| 9 | `run_diagnosis` | diagnosis | Composite: health + logs + metrics + traces + alerts | ✅ REAL |
| 10 | `execute_remediation_command` | remediation | Execute: restart/clear/reset/rotate/switch/increase | ⚠️ PARTIAL |
| 11 | `get_recent_changes` | analysis | Get recent git commits | ✅ REAL |
| 12 | `get_circuit_breaker_status` | observability | Get all circuit breaker states | ✅ REAL |

---

# 5. THE 9 API ENDPOINTS

All mounted at `/api/resilience`:

| Method | Path | Description | Input |
|--------|------|-------------|-------|
| `GET` | `/health` | Department health + agent list | None |
| `POST` | `/doctor/diagnose` | Full system diagnosis + health report | None |
| `POST` | `/doctor/analyze` | Analyze specific health data | `{ healthData }` |
| `POST` | `/healer/fix` | Execute fix prescription | `{ problem, rootCause, subsystem, severity? }` |
| `POST` | `/predictor/predict` | Predict from metrics | `{ metricsData? }` |
| `POST` | `/predictor/full` | Full system prediction | None |
| `POST` | `/commander/incident` | Report + coordinate incident | `{ title, description, affectedAgents?, severity? }` |
| `POST` | `/autopsy/analyze` | Analyze crash stack trace | `{ errorMessage, stackTrace?, file?, line? }` |
| `POST` | `/chaos/experiment` | Run a chaos experiment | `{ type?, description? }` |

---

# 6. HOW RSH HANDLES ERRORS (REAL-WORLD SCENARIO)

## 🎬 Scenario: "CEO Agent Keeps Crashing"

Here's exactly what happens step-by-step when something goes wrong:

```
⏰ TIME 00:00 — CHAOS MONKEY ATTACK
🐵 Chaos Engineer runs experiment: "Kill CEO Agent"
→ Simulates the CEO agent process crashing

⏰ TIME 00:02 — DOCTOR DETECTS
🩺 System Doctor sees the health check fails for CEO-AI
→ Uses tool: check_subsystem_health("ceo-agent")
→ CEO-AI status: DOWN ❌
→ Runs full diagnosis:
  • read_recent_logs(100, "ceo")
  • get_system_metrics("all")
  • get_active_alerts()
  • get_circuit_breaker_status()

⏰ TIME 00:05 — DOCTOR DIAGNOSES
🩺 Doctor analyzes the data:
  "CEO Agent crashed at 14:00:00
   Last 100 logs show: 'FATAL: Out of Memory'
   3 crashes in the last 24 hours (same pattern)
   Memory usage was at 92% before crash
   Circuit breaker: OPEN for CEO-AI (tripped 3x)"

→ Prescription: "Restart CEO-AI with increased memory limit.
   Root cause: possible memory leak.
   Confidence: HIGH (85%)
   Risk: SAFE"

⏰ TIME 00:06 — HEALER EXECUTES OPERATIONAL FIX
🔧 Auto-Healer receives prescription:
  1. Validates: YES, this is safe
  2. Creates rollback point: saves current memory config
  3. Executes: restart_service("ceo-agent", { memoryLimit: "4GB" })
     → Uses execute_remediation_command tool
     → This will be REAL after Fix #1
  4. Verifies: check_subsystem_health("ceo-agent") → status: HEALTHY ✅
  5. Monitors for 5 minutes...

⏰ TIME 00:10 — PREDICTOR WARNS
🔮 Predictive Guardian sees the pattern:
  "CEO-AI crashed 3 times in 24 hours
   Memory grows 200MB/hour when running
   At this rate: will crash again in ~4 hours
   Prediction: RECURRING — 90% confidence
   Root cause is likely a CODE BUG, not a config issue"

⏰ TIME 00:12 — AUTOPSY INVESTIGATES
🔍 Code Autopsy receives the crash data:
  "Analyzing crash at ceo-agent...

  Stack trace shows:
  → server/agents/ceo-ai.ts:142 (generateStrategy)
  → server/ai/providers/anthropic.ts:89 (streamResponse)
  → node_modules/... (buffer append)

  Root cause: In ceo-ai.ts:142, the strategy array grows
  indefinitely — every strategy is kept in memory with
  no limit. After ~500 strategies, OOM crash.

  Recent git changes (tool: get_recent_changes):
  → commit 3 days ago: "Add strategy history tracking"
  → This commit introduced the unbounded array

  Recommended fix:
  → ceo-ai.ts:142 — add `.splice(maxStrategies)` to cap
    the strategy history array at 100 entries
  → This is a SOURCE CODE FIX, not an operational fix"

⏰ TIME 00:15 — INCIDENT COMMANDER COORDINATES
⚡ Commander creates incident:
  "INCIDENT INC-2026-001
   Severity: SEV-3 (MEDIUM)
   CEO Agent crashing repeatedly
   Timeline:
   → 00:02 Detected by System Doctor
   → 00:06 Auto-Healer restarted (operational fix)
   → 00:10 Predictor flagged recurring pattern
   → 00:12 Autopsy identified root cause (code bug)

   Status: RESOLVED (operational)
   But requires: CODE FIX from engineering

   Post-mortem written:
   Root Cause: Unbounded array in ceo-ai.ts:142
   Fix: Operational restart + memory limit increase
   Prevention: Add array cap to strategy history
   → HANDED TO ENGINEERING TEAM"

⏰ TIME 00:16 — REPORT HANDED TO ENGINEERING
📋 Autopsy Report is sent to your Engineering Team:
  "Here's the complete report:
   • What crashed: CEO Agent
   • When: 14:00:00 UTC
   • Root Cause: Memory leak in ceo-ai.ts:142
   • Evidence: Stack trace, git blame, log excerpts
   • Recommended Fix: Add array size limit
   • Files affected: server/agents/ceo-ai.ts

   Your team needs to:
   1. Open the file
   2. Read line 142
   3. Add the splice() fix
   4. Run tests
   5. Deploy"

⏰ TIME 1 DAY LATER — ENGINEERING FIXES THE CODE
👨‍💻 Engineering Team:
  1. Reads the autopsy report from RSH
  2. Opens server/agents/ceo-ai.ts
  3. Fixes line 142: adds `.splice(0, strategies.length - 100)`
  4. Runs tests: ✅ pass
  5. Pushes fix to GitHub
  6. Deploys to production

⏰ TIME 1 DAY + 1 HOUR — VERIFICATION
🩺 System Doctor check: CEO Agent running for 24 hours without crash 🎉
🐵 Chaos Engineer: "CEO memory leak is fixed. Testing other agents..."
```

## 📋 Key Takeaway

```
RSH handles:    Operational fix (restart, increase memory)
                Detection + Diagnosis + Autopsy Report
                
Engineering:    Source code fix (edit the file, patch the bug)
                Test + Deploy + Verify
                
RSH does NOT:   Edit source code, create PRs, deploy code
```

---

# 7. GITHUB INTEGRATION — HOW RSH CONNECTS TO CODEBASE

## 🔴 Current Problem

Right now RSH has **zero connection to GitHub**:

```
RSH detects bug → writes autopsy report → 📄 sits in server logs
                                          ↓
                                  ❌ No GitHub issue created
                                  ❌ No way to notify engineering team
                                  ❌ No way to read source files at crash lines
                                  ❌ No way to create a PR
```

The only tool touching code is `get_recent_changes` which runs `git log` locally — read-only, just shows recent commit messages.

## ✅ What We Need to Add

### 3 New Tools for GitHub Integration

| # | Tool Name | What It Does | Who Uses It |
|---|-----------|-------------|-------------|
| 1 | `create_github_issue` | Create a GitHub issue with full autopsy report, stack trace, and recommended fix | 🔍 Code Autopsy |
| 2 | `read_source_file` | Read any source file at a specific line range (e.g. `ceo-ai.ts:140-150`) | 🔍 Code Autopsy, 🐛 Bug Fixer |
| 3 | `search_code` | Search entire codebase for patterns (e.g. `unbounded array`, `memory leak`) | 🔍 Code Autopsy, 🐛 Bug Fixer |

### How `create_github_issue` Works

```
Input:
  title: "CEO Agent crash: memory leak in server/agents/ceo-ai.ts:142"
  body: "## Autopsy Report
         **Error:** Cannot read properties of undefined
         **Root Cause:** Unbounded strategy array at ceo-ai.ts:142
         **Stack Trace:** ...
         **Recommended Fix:** Add .splice() to cap array at 100
         **Confidence:** 85%
         **Detected By:** RSH System Doctor + Code Autopsy"
  labels: ["bug", "rsh-autopsy", "high-severity"]
  assignee: "engineering-lead" (optional)

Output:
  { issueUrl: "https://github.com/org/repo/issues/42", issueNumber: 42 }
```

### How `read_source_file` Works

```
Input:
  filePath: "server/agents/ceo-ai.ts"
  startLine: 140
  endLine: 150

Output:
  {
    filePath: "server/agents/ceo-ai.ts",
    lines: [
      { line: 140, content: "    const strategies = []" },
      { line: 141, content: "    for (const input of inputs) {" },
      { line: 142, content: "      strategies.push(generateStrategy(input))" },
      { line: 143, content: "    }" },
      { line: 144, content: "    // BUG: array never trimmed" },
      ...
    ],
    totalLines: 500,
    sourceUrl: "https://github.com/org/repo/blob/main/server/agents/ceo-ai.ts#L140-L150"
  }
```

### How `search_code` Works

```
Input:
  pattern: "strategies.push"
  fileType: "*.ts"
  maxResults: 10

Output:
  {
    results: [
      { file: "server/agents/ceo-ai.ts", line: 142, match: "strategies.push(...)" },
      { file: "server/CFO/financial-agent.ts", line: 89, match: "strategies.push(...)" }
    ],
    totalMatches: 2,
    searchUrl: "https://github.com/org/repo/search?q=strategies.push"
  }
```

### Why This Is Better Than Current

```
BEFORE (current):
🔍 Autopsy: "The bug is at ceo-ai.ts:142"
            (can't read it, can't create issue)
            → Report sits in log file forever

AFTER (with GitHub):
🔍 Autopsy: reads ceo-ai.ts:140-150 ✓
            → "I see the bug: strategies array never trimmed"
            Creates GitHub issue #42 ✓
            → Engineering team gets notified ✓
            → Issue has full stack trace + fix recommendation ✓
```

## ⚙️ How GitHub Authentication Works

The tools need a GitHub token to work:

```
Config:
  GITHUB_TOKEN:           "ghp_..." (from .env or secrets store)
  GITHUB_REPO:            "org/business-os"
  GITHUB_DEFAULT_LABELS:  ["rsh-autopsy", "bug"]

Authentication flow:
  1. Read token from server/store/env
  2. If no token → return error: "GitHub not configured. Set GITHUB_TOKEN"
  3. If token expired → return error: "Token expired. Refresh it"
  4. If rate limited → return error with reset time

Security:
  - Token NEVER logged or exposed in tool output
  - Token stored in environment variables only
  - Token validated before each API call
```



# 8. HOW RSH ACCESSES CODE (READ-ONLY)

## 🔍 Current Read-Only Code Access Tools (Before GitHub)

As of today, RSH agents have NO tools to write files or edit code. They can READ code-related data:

| Tool | What It Can Read | What It Cannot Do |
|------|-----------------|-------------------|
| `read_recent_logs` | Error log lines with module, severity, timestamp | Cannot write to log files |
| `get_recent_changes` | Git commit history (hash, date, message) | Cannot git commit or push |
| `get_recent_traces` | Distributed tracing spans | Cannot modify tracing data |
| `get_circuit_breaker_status` | Which subsystems are blocked/cooldown | Cannot change circuit breaker thresholds |

## 🚫 What RSH Cannot Access (Even After GitHub)

Even with GitHub tools, RSH remains **READ-ONLY for code**. These tools only report issues:

```
❌ Edit source files             → No file_write tool (reserved for Engineering)
❌ Create git commits/PRs        → No git commit/push tool (reserved for Engineering)
❌ Run tests                     → No test runner tool
❌ Deploy code                   → No deploy tool
❌ Install/update packages       → No npm/pip tool
❌ Access databases              → No query tool
❌ Access environment secrets    → No secrets tool (by design)
```

## 🧬 How Code Autopsy Works (With GitHub Tools)

The Autopsy agent receives a stack trace like:

```
Error: Cannot read properties of undefined (reading 'data')
    at generateReport (server/agents/ceo-ai.ts:142:23)
    at processTask (server/agents/agent-runtime.ts:89:12)
    at runAgent (server/index.ts:456:5)
```

**What Autopsy CAN do (with GitHub tools):**
```
1. ✓ Parse the stack trace → extract file:line (ceo-ai.ts:142)
2. ✓ read_source_file("ceo-ai.ts", 140, 150)
   → Reads actual source code: "strategies.push()" — no cap!
3. ✓ get_recent_changes()
   → "Commit 3 days ago added strategy tracking"
4. ✓ Check error logs → "Same error 5 times in 1 hour"

Result: "THE BUG IS HERE: line 142 pushes to array without limit.
Previous similar errors: 5 in last hour.
Creating GitHub issue..."

5. ✓ create_github_issue("Memory leak in ceo-ai.ts:142", ...)
   → GitHub Issue #42 created ✅
   → Engineering team notified automatically ✅
```

**What Autopsy STILL CANNOT do:**
```
✗ Apply the fix (no file_write tool)
✗ Create a PR (no git commit/push tool)
✗ Deploy the fix (no deploy tool)
```

**This is intentional.** RSH detects, diagnoses, and files reports. The **Engineering Department** (next section) or your human team applies fixes.



# 9. ENGINEERING DEPARTMENT — FUTURE AI AGENTS FOR CODE FIXING

> ⚠️ **FUTURE BUILD** — The `engineering` department ID already exists in the codebase with **zero agents**. These agents would be added in a future phase.

## What Engineering Agents Would Do

```
RSH detects bug →
creates GitHub issue →
🐛 Bug Fixer reads issue →
reads source code →
edits file →
runs tests →
🔄 PR Creator creates PR →
👨‍💻 Human engineer reviews + merges
```

## The 3 Engineering Agents

### Agent 1: 🐛 Bug Fixer AI

**Role:** Reads RSH autopsy reports, reads source code at crash location, applies the fix.

**Tools:**
| Tool | What It Does |
|------|-------------|
| `read_source_file` | Read any source file |
| `edit_file` | Apply a specific code change (find + replace) |
| `read_github_issue` | Read RSH's issue with full autopsy |
| `search_code` | Find similar patterns across codebase |

**System Prompt (draft):**
```
You are 🐛 Bug Fixer AI — the code surgeon.

YOUR MISSION:
Read RSH autopsy reports, understand the root cause,
and fix the bug in the source code.

YOUR PROCESS:
1. RECEIVE a GitHub issue created by RSH Code Autopsy
2. READ the source file at the crash location
3. UNDERSTAND what the code is trying to do
4. DESIGN the fix — what needs to change?
5. APPLY the fix — use edit_file to make the change
6. RUN tests to verify the fix works
7. REPORT back: "Fixed. Tests pass. Ready for PR."

RULES:
- Never fix more than the issue describes (scope creep)
- Always read the code BEFORE editing
- If you don't understand the code, ask for help
- If confidence < 80%, leave a comment instead of fixing
- After fixing, run tests. If tests fail, rollback + retry
```

**How `edit_file` Works:**
```
Input:
  filePath: "server/agents/ceo-ai.ts"
  oldString: "strategies.push(generateStrategy(input))"
  newString: "strategies.push(generateStrategy(input)); if (strategies.length > 100) strategies.splice(0, strategies.length - 100)"
  description: "Cap strategy array at 100 entries to prevent OOM"

Output:
  { success: true, filePath: "server/agents/ceo-ai.ts", line: 142, diff: "..." }
```

### Agent 2: 🔄 PR Creator AI

**Role:** After Bug Fixer applies the fix, create a GitHub PR with proper commit message.

**Tools:**
| Tool | What It Does |
|------|-------------|
| `git_create_branch` | Create a new branch from main |
| `git_commit` | Stage + commit the fix |
| `git_push` | Push branch to GitHub |
| `create_pull_request` | Create PR with description linking to the RSH issue |

**System Prompt (draft):**
```
You are 🔄 PR Creator AI — the deployment engineer.

YOUR MISSION:
Take the fix from Bug Fixer, create a proper Git branch,
commit the change, push to GitHub, and open a PR.

YOUR PROCESS:
1. READ the Bug Fixer's changes
2. CREATE a branch: "fix/ceo-ai-memory-leak"
3. COMMIT with message format:
   "fix(ceo-ai): cap strategy array to prevent OOM crash
   
   Root cause: strategies.push() without size limit caused
   unbounded memory growth after ~500 iterations.
   
   Fix: added splice() to cap at 100 entries.
   
   Closes RSH issue #42"
4. PUSH to GitHub
5. CREATE PR with labels ["bug", "rsh-autopsy"]

RULES:
- Branch name format: fix/<component>-<issue>
- Commit message must link to the RSH issue
- PR description includes: problem, root cause, fix, testing
- Add engineering team as reviewers
```

### Agent 3: ✅ QA Validator AI

**Role:** Before the fix is committed, run tests and verify nothing is broken.

**Tools:**
| Tool | What It Does |
|------|-------------|
| `run_npm_test` | Run `npm test` or specific test file |
| `run_linter` | Run `npm run lint` |
| `run_typecheck` | Run `tsc --noEmit` |
| `read_test_file` | Read related test files to understand expected behavior |

**System Prompt (draft):**
```
You are ✅ QA Validator AI — the quality gate.

YOUR MISSION:
Before any fix is committed, verify it doesn't break anything.

YOUR PROCESS:
1. READ the Bug Fixer's changes
2. READ the related test files
3. RUN typecheck: "tsc --noEmit"
4. RUN linter: "npm run lint"
5. RUN tests related to the changed file
6. RUN full test suite
7. PASS or FAIL the gate

RULES:
- Never skip steps. All checks must pass.
- If typecheck fails, reject immediately.
- If linter fails, reject with specific error.
- If tests fail, read the error and identify what broke.
```

## The Full Engineering Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│ 🔍 RSH Code Autopsy                                                 │
│   Detects bug → reads source → creates GitHub Issue #42             │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 🐛 Bug Fixer AI (Engineering)                                       │
│   Reads Issue #42                                                   │
│   Reads ceo-ai.ts:140-150                                           │
│   Applies fix: caps array at 100                                    │
│   Runs tests: ✅ all pass                                           │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│ ✅ QA Validator AI (Engineering)                                    │
│   Runs typecheck: ✅ pass                                           │
│   Runs linter: ✅ pass                                              │
│   Runs test suite: ✅ 247/247 pass                                  │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 🔄 PR Creator AI (Engineering)                                      │
│   Creates branch: fix/ceo-ai-memory-leak                            │
│   Commits fix                                                       │
│   Pushes to GitHub                                                  │
│   Opens PR #89 → labels: ["bug", "rsh-autopsy"]                     │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 👨‍💻 Human Engineering Team                                         │
│   Reviews PR #89                                                    │
│   Approves + Merges                                                 │
│   Deploys to production                                             │
└─────────────────────────────────────────────────────────────────────┘
```



# 10. FULL PIPELINE: RSH + GITHUB + ENGINEERING TOGETHER

## 🎬 Complete Real-World Scenario

```
⏰ T=00:00 — 🐵 CHAOS ENGINEER
"Let me test if CEO Agent can survive a memory spike..."
→ Runs: chaos experiment "memory_spike" on CEO Agent

⏰ T=00:02 — 🩺 SYSTEM DOCTOR
Health check fails for CEO-AI!
→ check_subsystem_health("ceo-agent") → DOWN ❌
→ read_recent_logs(100, "ceo") → "FATAL: OOM"
→ get_system_metrics() → memory at 95%

Diagnosis: "CEO Agent crashed. OOM. Memory at 95%.
            Not the first time — 3 crashes in 24h."

⏰ T=00:05 — 🔧 AUTO-HEALER
Receives prescription: restart CEO-AI with more memory
→ execute_remediation_command("restart_service", "ceo-agent")
→  RESTART initiated... health check... ✅ ALIVE

⏰ T=00:08 — 🔮 PREDICTIVE GUARDIAN
Analyzes trends: "CEO-AI memory grows 200MB/hour
→ will crash again in ~4 hours
→ This is a CODE BUG, not operational
→ Confidence: 90%"

⏰ T=00:10 — 🔍 CODE AUTOPSY (WITH GITHUB TOOLS)
Receives stack trace from the crash
→ read_source_file("ceo-ai.ts", 140, 150)
→  Line 142: "strategies.push()" — no limit!
→ get_recent_changes()
→  "3 days ago — commit 'Add strategy history'"
→ search_code("strategies.push", "*.ts")
→  "2 similar patterns found"

Autopsy Report:
  "ROOT CAUSE: strategies.push() at line 142 never trims.
   Array grows unbounded → OOM after ~500 strategies.
   Introduced in commit 3 days ago.
   Similar pattern in CFO agent (line 89).
   
   FIX: Add .splice(0, strategies.length - 100) after push."

→ create_github_issue("[RSH] CEO-AI OOM crash: memory leak", ...)
→ ✅ GitHub Issue #42 created!
→ Labels: ["bug", "rsh-autopsy", "high-severity"]

⏰ T=00:12 — NOTIFICATION
Engineering team gets notified: "New RSH issue #42"
→ Team lead assigns it to Bug Fixer AI

⏰ T=00:15 — 🐛 BUG FIXER AI (ENGINEERING)
Reads Issue #42
→ read_source_file("ceo-ai.ts", 135, 160)
→ Understands the code context
→ Designs fix: trim array when it exceeds 100
→ edit_file("ceo-ai.ts", "strategies.push(generateStrategy(input))",
            "strategies.push(generateStrategy(input));\n    if (strategies.length > 100) strategies.splice(0, 50)")
→ ✅ Fix applied at line 142

⏰ T=00:17 — ✅ QA VALIDATOR
→ tsc --noEmit ✅
→ npm run lint ✅
→ npm test -- --testPathPattern="ceo" ✅
→ npm test ✅ (247/247 pass)

⏰ T=00:19 — 🔄 PR CREATOR
→ git_create_branch("fix/ceo-ai-memory-leak")
→ git_commit("fix(ceo-ai): cap strategy array to prevent OOM crash")
→ git_push()
→ create_pull_request("Fix #42: CEO-AI OOM crash")
→ ✅ PR #89 created!
→ Reviewers: engineering team
→ Labels: ["bug", "rsh-autopsy"]

⏰ T=02:00 — 👨‍💻 HUMAN ENGINEER REVIEWS
→ Reads PR #89
→ Reads linked issue #42
→ Sees: RSH detected it → Autopsy diagnosed it → Bug Fixer fixed it → QA validated → PR ready
→ Approves + Merges ✅

⏰ T=02:30 — DEPLOYED TO PRODUCTION
→ CEO-AI running with fix
→ 🩺 System Doctor confirms: "No crash in 24 hours" ✅

⏰ T=1 WEEK — VERIFICATION
→ 🐵 Chaos runs same experiment: "memory_spike"
→ CEO-AI survives! Array capped at 100, no crash.
→ Resilience score: 10/10 ✅
```

## 📊 Summary of What Each System Does

| System | Role | Tools | Output |
|--------|------|-------|--------|
| 🏥 **RSH Department** | Detect + Diagnose + Operational Fix | 12 observability tools + `create_github_issue` + `read_source_file` | GitHub Issue with full autopsy |
| 🐛 **Bug Fixer** (Engineering) | Read issue + Read code + Apply fix | `read_source_file`, `edit_file`, `run_tests` | Fixed source code |
| ✅ **QA Validator** (Engineering) | Verify fix doesn't break anything | `run_typecheck`, `run_linter`, `run_test` | Pass/Fail gate |
| 🔄 **PR Creator** (Engineering) | Git branch + Commit + Push + PR | `git_create_branch`, `git_commit`, `git_push`, `create_pull_request` | GitHub PR |
| 👨‍💻 **Human Team** | Review + Merge + Deploy | GitHub UI | Deployed fix in production |

---

# 8. 🔧 FIX #1 — MAKE 4 STUB ACTIONS REAL

## File: `server/resilience/tools/index.ts` (lines 255-297)

### Current Code (Stub):
```typescript
case 'restart_service': {
  return { success: true, action, target, message: `Service ${target} restart initiated`, durationMs: Date.now() - startTime };
}
// Same pattern for increase_pool, rotate_logs, switch_provider
```

### What Each Stub Will Do When Real:

#### 🔄 `restart_service`
```
What happens:
1. Read service config from server/store/config: {
     command: "node dist/agents/ceo-ai.js",
     pid: 1234,
     healthCheck: "/health"
   }
2. Kill existing process: process.kill(targetPid, 'SIGTERM')
3. Wait 2 seconds for graceful shutdown
4. Spawn new process: child_process.spawn(service.command)
5. Store the new PID
6. Health check: wait up to 10s for new process to respond
7. If health check fails → rollback (try to restore old process)
8. Return: { success: true, newPid: 5678, ... }

Error handling:
- Process not found → "Service not running, starting fresh"
- Kill fails → "Force kill failed, trying SIGKILL"
- Spawn fails → "Failed to start: ${error.message}"
- Health check timeout → "Process started but not responding"
```

#### 📊 `rotate_logs`
```
What happens:
1. Find log directory: path.join(process.cwd(), 'logs')
2. List all .log files
3. For each file older than 24h:
   a. Read file content
   b. Gzip compress: zlib.gzipSync(content)
   c. Save as: logs/old/2026-07-15_ceo-ai.log.gz
   d. Truncate original: fs.truncateSync(logPath, 0)
4. Delete archives older than config.logRetentionDays (default 30)
5. Log the rotation: "Rotated 5 log files, freed 120MB"
6. Return: { success: true, filesRotated: 5, spaceFreedMb: 120 }

Error handling:
- Log dir missing → create it
- File busy → skip, try next
- Gzip fails → skip file, report error
```

#### 🔀 `switch_provider`
```
What happens:
1. Read provider config from server/store/env: {
     providers: {
       anthropic: { key: 'sk-ant-...', active: true },
       openai: { key: 'sk-...', active: false }
     }
   }
2. Validate target provider exists
3. If target is already active → return "already active"
4. Deactivate current provider: close active connections
5. Activate target provider: test with a simple API call
6. If test fails → rollback to previous provider
7. Update config: set former provider to inactive, new to active
8. Return: { success: true, oldProvider: 'anthropic', newProvider: 'openai' }

Error handling:
- Provider not found → "Unknown provider. Available: anthropic, openai, google"
- Test call fails → "Provider ${target} not responding, staying on current"
- No providers configured → "No providers in config"
```

#### 📈 `increase_pool`
```
What happens:
1. Read pool config from server/store/config: {
     connectionPools: {
       database: { min: 5, max: 20, current: 12, ... }
     }
   }
2. Validate pool target exists
3. Get increase amount: args.params?.amount || 5
4. Calculate new max: currentMax + increaseAmount
5. Cap at absolute max: Math.min(newMax, 100) // Never exceed 100
6. Update pool config in store
7. If pool has a resize API → call pool.resize(newMax)
8. Return: { success: true, pool: target, oldMax, newMax, increasedBy }

Error handling:
- Pool not found → "Unknown pool. Available: database, cache, http"
- Pool at absolute max → "Pool already at maximum (100)"
- Resize fails → "Config updated but resize failed: ${error}"
```

### Agent Status Tool Fix (line 181-201):

```typescript
// Current: placeholder
// After: Query actual agent runtime
async execute(args) {
  const { getAgentLifecycle } = await import('../../agents/lifecycle');
  const agentStates = getAgentLifecycle();
  if (args.agentId) {
    const agent = agentStates.find(a => a.id === args.agentId);
    return agent || { error: `Agent ${args.agentId} not found` };
  }
  return {
    agents: agentStates.map(a => ({
      id: a.id,
      status: a.status, // 'alive' | 'degraded' | 'dead' | 'error'
      lastHeartbeat: a.lastHeartbeat,
      uptimeMs: a.uptimeMs,
    })),
    count: agentStates.length,
    healthyCount: agentStates.filter(a => a.status === 'alive').length,
  };
}
```

---

# 9. 🔧 FIX #2 — FRONTEND RSH DASHBOARD PAGE

## New File: `src/pages/RSHDashboard.tsx`

### Layout:
```
┌────────────────────────────────────────────────────────────┐
│  ⚡ Resilience & Self-Healing Department                   │
│  🟢 Overall Health: 92%  |  🤖 4/6 Agents Active          │
├────────────────────────────────────────────────────────────┤
│ ┌────────────────┐ ┌────────────────┐ ┌──────────────────┐ │
│ │ 🩺 System Doctor│ │ 🔧 Auto-Healer │ │ 🔮 Predictive    │ │
│ │ 🟢 Last run: 2m │ │ 🟢 Last fix: 5m│ │ 🟡 Last pred: 1h │ │
│ │ Diagnoses: 47   │ │ Fixes: 142     │ │ Predictions: 89  │ │
│ │ Accurracy: 94%  │ │ Success: 98%   │ │ Accuracy: 76%    │ │
│ └────────────────┘ └────────────────┘ └──────────────────┘ │
│ ┌────────────────┐ ┌────────────────┐                       │
│ │ ⚡ Commander    │ │ 🔍 Code Autopsy│                       │
│ │ 🟢 Last inc: 3h│ │ 🟢 Last case:30│                       │
│ │ Active: 0      │ │ Cases: 156     │                       │
│ │ Resolved: 12   │ │ Fixes Accepted: 89%                    │
│ └────────────────┘ └────────────────┘                       │
│                                                              │
│ 🐵 Chaos Monkey ──────────────────────────────────────────  │
│ Status: 🟢 Running     [■ Stop] [🔄 New Experiment]          │
│ ┌────────────────────────────────────────────────────────┐  │
│ │ Experiment Log (live streaming):                       │  │
│ │ [14:00:02] 🐵 Agent kill: CEO-AI ✘ → detected 3s ✅   │  │
│ │ [14:00:15] 🩺 Diagnosis: OOM crash → root cause found │  │
│ │ [14:00:22] 🔧 Fix: restart + memory limit increase ✅ │  │
│ │ [14:00:30] 🔮 Prediction: will recur in 4h (90% conf) │  │
│ │ [14:00:35] 🔍 Autopsy: array bug in ceo-ai.ts:142     │  │
│ └────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────┘
```

### Data Sources:
- `GET /api/resilience/health` — Agent statuses + health %
- `POST /api/resilience/chaos/experiment` — Start/stop experiments
- WebSocket or polling for live log feed

### States:
- **Loading:** Skeleton cards with pulse animation
- **Error:** Red banner "Failed to load RSH status. Retry?"
- **Empty:** First time setup — "No incidents yet. Run a chaos experiment to test resilience."
- **Normal:** Green health, all agents online
- **Warning:** Yellow health, some agents degraded
- **Critical:** Red health, agents down, active incidents

---

# 10. 🔧 FIX #3 — DASHBOARD WIDGET

## New File: `src/components/Dashboard/WidgetRSH.tsx`

### Layout (small card for FounderDashboard):
```
┌──────────────────────────────────────┐
│ ⚡ RSH Department                     │
│ 🟢 Health: 92%    🤖 4/6 agents      │
│ 🕐 Last incident: 3 hours ago         │
│ 🔥 Active alerts: 2                  │
│                                      │
│ [View Full Dashboard →]              │
└──────────────────────────────────────┘
```

### Behavior:
- Polls `GET /api/resilience/health` every 30 seconds
- Health color changes: 🟢 >80%, 🟡 50-80%, 🔴 <50%
- Click "View Full Dashboard" → navigates to `/rsh`
- Shows dot notification if active alerts > 0

### States:
- **Loading:** Gray skeleton
- **Error:** "⚠️ RSH unavailable" with retry button
- **Normal:** Green with stats
- **Alert:** Red pulse animation when health drops below 50%

---

# 11. 🔧 FIX #4 — SETTINGS TAB

## New File: `src/components/Settings/RSHSettings.tsx`

### Layout:
```
┌──────────────────────────────────────────┐
│ ⚙️ RSH Department Settings              │
├──────────────────────────────────────────┤
│                                          │
│ 🔄 Auto-Heal                             │
│   Automatically restart failed services  │
│   [● ON] [○ OFF]                        │
│                                          │
│ 🔄 Max Restart Attempts                  │
│   How many times to retry before alert   │
│   [●─────────○──] 3                     │
│   1                          10          │
│                                          │
│ 🔄 Cooldown Between Restarts (seconds)   │
│   [  30  ]                               │
│                                          │
│ 🐵 Chaos Monkey Auto-Run                 │
│   [● ON] [○ OFF]                        │
│                                          │
│ 🐵 Chaos Schedule (cron)                 │
│   [  */6 * * * *  ]                     │
│   (every 6 hours)                        │
│                                          │
│ 📦 Log Retention Days                    │
│   [  30  ]                               │
│                                          │
│ 📊 Health Check Interval (seconds)       │
│   [  30  ]                               │
│                                          │
│ ┌──────────────────────────────────────┐ │
│ │         [Save Settings]              │ │
│ │         [Reset to Defaults]          │ │
│ └──────────────────────────────────────┘ │
└──────────────────────────────────────────┘
```

### Behavior:
- Loads settings from backend (or local state for now)
- Saves to backend endpoint when "Save" clicked
- "Reset to Defaults" reverts all fields
- Validates inputs: cron pattern, number ranges

---

# 12. 🔧 FIX #5 — WIRE INTO CODEBASE

## 5a. App Route (`src/App.tsx`)
```typescript
// Add import
import RSHDashboard from './pages/RSHDashboard';

// Add route (inside the route switch)
<Route path="/rsh" element={<RSHDashboard />} />
```

## 5b. Sidebar Nav (`src/components/Sidebar.tsx`)
```typescript
// Add nav item (in the navigation list)
{ icon: '⚡', label: 'RSH', path: '/rsh' }
```

## 5c. Founder Dashboard (`src/pages/FounderDashboard.tsx`)
```typescript
// Add import
import WidgetRSH from '../components/Dashboard/WidgetRSH';

// Add widget (in the widgets grid)
<WidgetRSH />
```

## 5d. Settings Page (`src/components/Settings.tsx`)
```typescript
// Add import
import RSHSettings from './Settings/RSHSettings';

// Add tab (in the tab list)
<Tab label="RSH">
  <RSHSettings />
</Tab>
```

## 5e. Dashboard Aggregator (`server/dashboard/aggregator.ts`)
```typescript
// Add to buildDashboardSummary():
async function collectResilienceMetrics() {
  try {
    const response = await fetch('http://localhost/api/resilience/health');
    const data = await response.json();
    return {
      health: data.status,
      activeAgents: data.agentCount,
      lastIncident: data.lastIncident || null,
      timestamp: new Date().toISOString(),
    };
  } catch {
    return { health: 'unavailable', activeAgents: 0, timestamp: new Date().toISOString() };
  }
}
```

---

# 13. 🔧 FIX #6 — UPDATE DOCS

## 13a. `docs/architecture/THE_BUSINESS_OS_BIBLE.md`

Add a new section (after existing departments):

```markdown
## 7. Resilience & Self-Healing Department (RSH)

**Purpose:** Emergency Room for the Business OS. Detects problems, diagnoses root causes,
performs operational fixes (restart, clear cache, rotate logs), predicts future failures,
and writes autopsy reports for the engineering team.

### 6 AI Agents
| Agent | ID | Role |
|-------|-----|------|
| 🩺 System Doctor | `system-doctor-ai` | Head of RSH. Monitors health 24/7, diagnoses root causes |
| 🔧 Auto-Healer | `auto-healer-ai` | Executes operational fixes (restart, clear, rotate) |
| 🔮 Predictive Guardian | `predictive-guardian-ai` | Forecasts future failures from trends |
| ⚡ Incident Commander | `incident-commander-ai` | Coordinates response to major incidents |
| 🔍 Code Autopsy | `code-autopsy-ai` | Deep analysis of crashes + stack traces |
| 🐵 Chaos Engineer | `chaos-engineer-ai` | Tests resilience by injecting controlled failures |

### 12 Tools
[table of all 12 tools with categories]

### 9 API Endpoints
All at `/api/resilience/...`

### Architecture
RSH agents use AgentRuntime.runStream() with real tool registries.
They detect operational issues, perform ER-style fixes, and hand off
code bugs to the engineering team via autopsy reports.
```

## 13b. `.opencode/BUILD_STATUS.md`

Mark RSH Department as built.

## 13c. `memory/loop-run-log.md`

Append: `| 2026-07-16 | ~2h | RSH Build | 6 agents, 12 tools, 9 endpoints | Created department, fixed stubs, built frontend | Phase 2 | Built |`

---

# 14. BUILD ORDER & STATS

## Build Order

```
Step 1: Fix #1 ── Make 4 stub actions REAL + fix agent status tool
         File: server/resilience/tools/index.ts

Step 2: Fix #2 ── Create RSH Dashboard page
         File: src/pages/RSHDashboard.tsx (NEW)

Step 3: Fix #3 ── Create dashboard widget
         File: src/components/Dashboard/WidgetRSH.tsx (NEW)

Step 4: Fix #4 ── Create settings tab
         File: src/components/Settings/RSHSettings.tsx (NEW)

Step 5: Fix #5 ── Wire into codebase
         Files: App.tsx, Sidebar.tsx, FounderDashboard.tsx,
                Settings.tsx, aggregator.ts

Step 6: Fix #6 ── Update docs
         Files: Bible.md, BUILD_STATUS.md, loop-run-log.md
```

## Summary Stats

| Metric | Count |
|--------|-------|
| New files to create | 3 (RSHDashboard.tsx, WidgetRSH.tsx, RSHSettings.tsx) |
| Existing files to edit | 8 (tools/index.ts, App.tsx, Sidebar.tsx, FounderDashboard.tsx, Settings.tsx, aggregator.ts, Bible.md, BUILD_STATUS.md) |
| Total new code | ~400 lines |
| Total changed code | ~150 lines |
| New npm packages | **Zero** |
| Compilation risk | Low (backend already passes tsc) |
| Runtime risk | Medium (4 stub actions touch real processes + filesystem) |

---

# 15. ARCHITECTURE DIAGRAM

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React)                                  │
│                                                                          │
│  ┌──────────────┐  ┌──────────────────┐  ┌──────────────────┐           │
│  │ Founder      │  │ RSH Dashboard    │  │ Settings Page    │           │
│  │ Dashboard    │  │ /rsh             │  │ /settings        │           │
│  │              │  │                  │  │                  │           │
│  │ WidgetRSH ◄──┼──┤ 5 Agent Cards    │  │ RSHSettings Tab  │           │
│  │ (mini status)│  │ Chaos Monkey Log │  │ (auto-heal, cron)│           │
│  └──────┬───────┘  └────────┬─────────┘  └──────────────────┘           │
│         │                   │                                            │
│         │       ┌───────────┴───────────┐                                │
│         └───────┤  Sidebar Nav Item     │                                │
│                 │  "⚡ RSH" → /rsh      │                                │
│                 └───────────────────────┘                                │
└─────────────────────────────────────────────────────────────────────────┘
                              │ HTTP
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        BACKEND (Hono Server)                             │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────┐         │
│  │              /api/resilience (9 endpoints)                   │         │
│  │                                                              │         │
│  │  GET /health  │  POST /doctor/*  │  POST /healer/fix        │         │
│  │  POST /predictor/*  │  POST /commander/incident             │         │
│  │  POST /autopsy/analyze  │  POST /chaos/experiment           │         │
│  └─────────────────────────┬───────────────────────────────────┘         │
│                            │                                            │
│                            ▼                                            │
│  ┌─────────────────────────────────────────────────────────────┐         │
│  │              RSH Department (server/resilience/)             │         │
│  │                                                              │         │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │         │
│  │  │ 🩺 Doctor   │  │ 🔧 Healer  │  │ 🔮 Predictor       │ │         │
│  │  │ agent.ts    │  │ agent.ts   │  │ agent.ts            │ │         │
│  │  └──────┬──────┘  └──────┬──────┘  └─────────┬───────────┘ │         │
│  │         │                │                    │              │         │
│  │  ┌──────┴────────────────┴────────────────────┴───────────┐ │         │
│  │  │              Tool Registry (12 tools)                   │ │         │
│  │  │                                                         │ │         │
│  │  │  ┌────────────────────────────────────────────────┐    │ │         │
│  │  │  │ REAL: readLogs, healthCheck, metrics, alerts,  │    │ │         │
│  │  │  │       traces, diagnosis, gitLog, circuitBreaker│    │ │         │
│  │  │  │ STUB→REAL: restart, rotate, switch, increase   │    │ │         │
│  │  │  └────────────────────────────────────────────────┘    │ │         │
│  │  └───────────────────────────────────────────────────────┘ │         │
│  │                                                              │         │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │         │
│  │  │ ⚡ Commander │  │ 🔍 Autopsy │  │ 🐵 Chaos           │ │         │
│  │  │ agent.ts    │  │ agent.ts   │  │ agent.ts            │ │         │
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ │         │
│  └─────────────────────────────────────────────────────────────┘         │
│                            │                                            │
│                            ▼                                            │
│  ┌─────────────────────────────────────────────────────────────┐         │
│  │              Existing Backend Systems (READ)                 │         │
│  │                                                              │         │
│  │  observability/  observability/  observability/  ai/        │         │
│  │  logger          health          alerts          circuit-   │         │
│  │  ────────────    ────────────    ────────────    breaker   │         │
│  │  readLogLines()  checkAllSubsys. fireAlert()     resetCB() │         │
│  │                                                              │         │
│  │  observability/  observability/  store/           child_    │         │
│  │  metrics         tracing         config           process   │         │
│  │  ────────────    ────────────    ────────────     git log   │         │
│  │  getAllMetrics() querySpans()    services, pools            │         │
│  └─────────────────────────────────────────────────────────────┘         │
└─────────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
                    │ AFTER BUILD: FULL PIPELINE                                    │
│                                                                          │
│  🔍 Autopsy writes report ──→ 🐛 create_github_issue("ceo-ai.ts:142")  │
│                                ↓                                         │
│                        ┌──────┴──────┐                                  │
│                        │  GitHub API  │                                  │
│                        │  Issue #42   │                                  │
│                        └──────┬──────┘                                  │
│                               │                                           │
│                               ▼                                           │
│  🐛 Bug Fixer AI ──→ reads Issue #42 ──→ read_source_file(ceo-ai.ts)    │
│                       ↓                                                   │
│                  edit_file(fix) ──→ tests pass ✅                        │
│                       ↓                                                   │
│  🔄 PR Creator AI ──→ git branch ──→ git commit ──→ git push            │
│                       ↓                                                   │
│                  create_pull_request("Fix #42") ✅                       │
│                       ↓                                                   │
│  👨‍💻 Human Reviews + Merges + Deploys                                   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

# 16. RISK ASSESSMENT

```
🟢 LOW RISK:
  - Backend already compiles clean (tsc --noEmit = 0 errors)
  - Frontend pages are isolated — can't break other pages
  - Zero new npm packages to install
  - All 6 agent files use existing AgentRuntime API

🟡 MEDIUM RISK:
  - 4 stub actions (restart_service, rotate_logs, switch_provider, increase_pool)
    will touch real processes/filesystem — needs runtime testing
  - Agent files depend on agentRuntime.runStream() — untested at runtime
  - Frontend polling may cause multiple API calls — add debounce

🔴 HIGH RISK:
  - None identified

TESTING REQUIRED AFTER BUILD:
  1. Start the server
  2. Hit GET /api/resilience/health — verify it returns agent list
  3. Call POST /api/resilience/doctor/diagnose — verify diagnosis runs
  4. Call POST /api/resilience/chaos/experiment — verify chaos runs
  5. Test restart_service with a real service name
  6. Test rotate_logs with actual log files
  7. Navigate to /rsh in browser — verify dashboard loads
  8. Check FounderDashboard for the RSH widget
  9. Check Settings for the RSH tab
```

---

# 🏁 FINAL CHECKLIST

## Before Building, Confirm:

## Phase 1 — RSH Department (NOW)

- [ ] Boss approves the blueprint
- [ ] Fix #1 stubs → real (4 actions + agent status tool)
- [ ] Fix #2 RSH Dashboard page created
- [ ] Fix #3 Dashboard widget created
- [ ] Fix #4 Settings tab created
- [ ] Fix #5 All wiring done (App.tsx, Sidebar, Dashboard, Settings, Aggregator)
- [ ] Fix #6 Docs updated
- [ ] TypeScript compiles (`tsc --noEmit`)
- [ ] Runtime tested (all 9 endpoints, frontend page loads)

## Phase 2 — GitHub Integration (NEXT)

- [ ] Add `create_github_issue` tool to RSH tools
- [ ] Add `read_source_file` tool to RSH tools
- [ ] Add `search_code` tool to RSH tools
- [ ] Wire GitHub token from env config
- [ ] Update Code Autopsy to auto-create issues
- [ ] Update RSH dashboard with GitHub issue count widget
- [ ] Test: crash → autopsy → GitHub issue created
- [ ] Update docs with GitHub integration

## Phase 3 — Engineering AI Team (FUTURE)

- [ ] Build 🐛 Bug Fixer agent with `edit_file` tool
- [ ] Build ✅ QA Validator agent with test runner tools
- [ ] Build 🔄 PR Creator agent with git/GitHub tools
- [ ] Wire Engineering agents into department routing
- [ ] Test: full pipeline crash → issue → fix → PR
- [ ] Update docs with Engineering Department
- [ ] Human review + deploy process established

---

*Blueprint generated 2026-07-16. Next step: Build after Boss approval.*
