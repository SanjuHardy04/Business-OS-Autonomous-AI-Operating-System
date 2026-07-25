# Implementation Plan: #21.2 — Agent Loop Workers

## Overview

Build a `LoopWorkersManager` that runs 4 long-lived background daemons with auto-restart, structured logging, and health endpoint exposure. Each worker is independent — own interval/loop, own error handling, own restart backoff.

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│                  LoopWorkersManager                         │
│                                                            │
│  ┌──────────────────┐  ┌──────────────────────────────┐   │
│  │  monitoringLoop   │  │  anomalyDetector              │   │
│  │  (30s interval)   │  │  (60s interval)               │   │
│  │  - provider health│  │  - revenue anomalies          │   │
│  │  - disk usage     │  │  - traffic anomalies          │   │
│  │  - backup status  │  │  - error anomalies            │   │
│  │  - rate limits    │  │  - cost anomalies             │   │
│  └────────┬─────────┘  └──────────┬───────────────────┘   │
│           │                       │                        │
│  ┌──────────────────┐  ┌──────────┴───────────────────┐   │
│  │  queueProcessor   │  │  agentHeartbeat               │   │
│  │  (continuous)     │  │  (10s interval)               │   │
│  │  - drain queue    │  │  - all agents report alive    │   │
│  │  - execute tasks  │  │  - auto-restart on missed     │   │
│  │  - handle empty   │  │  - zombie detection           │   │
│  └────────┬─────────┘  └──────────┬───────────────────┘   │
│           │                       │                        │
│           ▼                       ▼                        │
│  ┌──────────────────────────────────────────────┐         │
│  │  Worker Runner (auto-restart on crash)        │         │
│  │  - catch all errors                           │         │
│  │  - exponential backoff (1s, 2s, 4s, 8s...30s)│         │
│  │  - max consecutive failures before pause      │         │
│  │  - structured logging on every tick/cycle     │         │
│  └──────────────────────────────────────────────┘         │
│                                                            │
│  ┌──────────────────────────────────────────────┐         │
│  │  Health Endpoint (GET /api/loop-workers)      │         │
│  │  - per-worker status (running/stopped/failed) │         │
│  │  - uptime, tick count, last tick              │         │
│  │  - consecutive failures, last error           │         │
│  │  - overall health (healthy/degraded/critical) │         │
│  └──────────────────────────────────────────────┘         │
└────────────────────────────────────────────────────────────┘
```

## Existing Patterns to Follow

| Component | Pattern Source | Key Borrowed Design |
|-----------|---------------|-------------------|
| Timer-based loop | `scheduler/engine.ts` | `setInterval`, `start()/stop()`, `isRunning`, `health()` |
| Auto-restart | `always-on.ts` | Exponential backoff, max restarts, `scheduleRestart()` |
| Run history | `scheduler/store.ts` | JSONL append-only, `RunHistoryStore` |
| Anomaly detection | `infra/anomaly-detection.ts` | `AnomalyEngine.check()`, 5 detectors |
| Queue processing | `agents/queue.ts` | `AgentQueue` priority queue, event system |
| Heartbeat | `comm/index.ts` | Per-agent heartbeat, zombie detection |
| Lifecycle wiring | `scheduler/index.ts` | Module-level `let`, getters, init/shutdown |
| Health endpoint | All routes | `GET /health` returning structured JSON |
| Testing | `scheduler/__tests__/scheduler.test.ts` | `createTempDir()`, `afterEach` cleanup, factory helpers |

## Task List

### Task 1: Types + Config
- Zod schemas: LoopWorkerStatus, LoopWorkerHealth, LoopWorkersHealth, LoopWorkersConfig
- `tasks/plan.md` plan update

### Task 2: Manager Core (Worker Runner)
- `LoopWorkersManager` class with:
  - `registerWorker(name, task, intervalMs)` → registers a named worker
  - Internal `runWorkerLoop()` wrapper with try/catch + exponential backoff
  - `start()`, `stop()`, `startWorker(name)`, `stopWorker(name)`
  - `getHealth()`, `getStats()`

### Task 3: monitoringLoop Implementation
- Health check: existing HealthMonitor/HealthProbeManager
- Provider health: AI router providers
- Disk usage: `getSubDir()` disk stats
- Backup status: `server/backup.ts` status check
- Rate limits: current rate limiter state
- Structured logging per check

### Task 4: queueProcessor Implementation
- Continuous while-loop draining `agentQueue.dequeue()`
- Execute each task via AgentRuntime or directly
- `complete()`/`fail()` lifecycle
- Empty queue: poll with 500ms interval
- Configurable max concurrent tasks

### Task 5: anomalyDetector Implementation
- Collect revenue/traffic/error data from existing systems
- Feed into `AnomalyEngine.check(agentId, detectorId, data)`
- Structured logging per detection cycle
- Metrics collection

### Task 6: agentHeartbeat Implementation
- Query all registered agents from `AlwaysOnAgentManager` / `ServiceRegistry`
- Check `lastHeartbeat` per agent
- Log missed agents, auto-restart via `AlwaysOnAgentManager.scheduleRestart()`
- Track per-agent heartbeat stats

### Task 7: Routes + Wiring
- `GET /api/loop-workers/health` — full health report
- `GET /api/loop-workers/stats` — per-worker stats
- `POST /api/loop-workers/restart/:name` — restart specific worker
- Wire in `server/index.ts` init/shutdown
- Barrel exports in `agents/index.ts`

### Task 8: Tests
- Manager lifecycle: start, stop, all workers start/stop
- Auto-restart on crash: worker that throws restarts with backoff
- monitoringLoop: health check collection, error handling
- queueProcessor: queue drain, empty queue handling
- anomalyDetector: integration with AnomalyEngine
- agentHeartbeat: agent check, missed detection
- Edge cases: all workers, individual start/stop, double start/stop

## Conditional Skills Check

| Skill | Condition | Verdict |
|-------|-----------|---------|
| `api-and-interface-design` | API design? | Yes — route endpoint design → **LOAD** |
| `frontend-ui-engineering` | UI component? | No — backend-only |

## Files to Create
- `server/agents/loop-workers/types.ts`
- `server/agents/loop-workers/manager.ts`
- `server/agents/loop-workers/workers/monitoring-loop.ts`
- `server/agents/loop-workers/workers/queue-processor.ts`
- `server/agents/loop-workers/workers/anomaly-detector.ts`
- `server/agents/loop-workers/workers/agent-heartbeat.ts`
- `server/agents/loop-workers/index.ts`
- `server/routes/loop-workers.ts`
- `server/agents/loop-workers/__tests__/loop-workers.test.ts`

## Files to Modify
- `server/agents/index.ts` — add barrel exports
- `server/index.ts` — import + init/shutdown wiring

## Risks
- Existing timer systems (index.ts `_appTimers`) must not conflict — manager uses own timer tracking
- Auto-restart loops must not cascade on systematic failure — bounded by max-consecutive-failures
- queueProcessor must handle empty queue gracefully (no busy-spin)
