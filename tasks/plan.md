# Plan: #92 Real-time Agent Health Dashboard

## Objective

Build a live dashboard showing real-time health status of all agents — health scores, error rates, response latencies, queue depth, uptime — streamed via SSE (the project's established real-time transport, no WebSocket infrastructure exists).

## Architecture

```
┌──────────────────────────────────────────────┐
│  Frontend (React + SSE)                       │
│                                                │
│  useAgentHealthSSE ─── connects to /api/agent-health/stream
│       │                                        │
│       ▼                                        │
│  AgentHealthDashboard component                │
│  - Agent status grid (healthy/degraded/critical)
│  - Per-agent detail panel                      │
│  - Queue depth overview                        │
│  - Real-time alerts feed                       │
│                                                │
│  Wire: App.tsx (activeView routing)            │
│  + Sidebar entry                               │
│  + api.client.ts namespace                     │
└──────────────────────┬───────────────────────┘
                       │ SSE (text/event-stream)
                       ▼
┌──────────────────────────────────────────────┐
│  Backend (Hono + SSE)                         │
│                                                │
│  GET /api/agent-health/stream                  │
│  - Polls AgentHealthMonitor.getScores()         │
│  - Polls AgentQueue.getStats()                 │
│  - Polls HealthProbeRunner results             │
│  - Polls AgentPerformanceAnalytics metrics     │
│  - Emits SSE events every 2s                  │
│                                                │
│  Existing REST endpoints (currently unmounted) │
│  GET /api/agent-health/ → scores               │
│  GET /api/agent-health/stats → stats           │
│  GET /api/agent-health/alerts → alerts         │
│  GET /api/agent-health/:agentId → per-agent    │
│                                                │
│  Wire: import + mount in server/index.ts       │
└──────────────────────────────────────────────┘
```

## Data Sources

| Source | Import | Data |
|--------|--------|------|
| `AgentHealthMonitor` | `health-score.ts` | `.getScores()` → HealthScoreResult[] (status, totalRuns, successRate, avgLatency, cost, trend) |
| `AgentQueue` | `queue.ts` | `.getStats()` → QueueStats (queued, running, completed, failed) |
| `AgentPerformanceAnalytics` | `analytics.ts` | `.getAllMetrics()` → AgentMetrics[] (runs, tokenUsage, avgLatency, errorRate) |
| `HealthProbeRunner` | `health-probes.ts` | `.getResults()` → probe results |

## SSE Event Format

```
event: health
data: { agentId, status, score, totalRuns, successRate, avgLatency, avgCost, trend }

event: queue
data: { queued, running, completed, failed, total }

event: probe
data: { agentId, status, lastCheck, responseTimeMs }

event: alert
data: { agentId, message, severity, timestamp }
```

## Dependency Graph

```
Task 1 (Backend route mount + SSE endpoint)
  → Task 2 (Frontend SSE hook + API client)
  → Task 3 (Frontend AgentHealthDashboard component)
  → Task 4 (Integration: App.tsx + Sidebar)
```

## Success Criteria

- [ ] Server emits SSE events with health data every 2s
- [ ] Frontend connects via EventSource and renders live data
- [ ] Dashboard shows status grid with health/status per agent
- [ ] Queue depth panel updates in real time
- [ ] Alerts feed shows latest health alerts
- [ ] Sidebar entry navigates to dashboard
- [ ] All existing tests still pass
