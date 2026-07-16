# Implementation Plan: P1 Multi-Agent Orchestration — 10 Items

> **Goal:** Build 10 P1 items (#12-#21) from AGENT_RUNTIME_BUILD_TODO.md in one session.
> **Total new files:** ~30 · **New tests:** ~300+

---

## Architecture Decisions

1. **Orchestration patterns are standalone classes** — SequentialPipeline, ManagerWorkerPipeline, SwarmPipeline. Each takes `AgentRuntime` (singleton) + optional config. No shared base class (YAGNI).
2. **Subagent system is a unified module** — `server/agents/subagent/` with spawner, config, recovery, steering. Orphan recovery is baked into the spawner (not separate).
3. **Context management is a subsystem** — `server/agents/context/` with assembler, maintenance engine, compressor. Each reusable by orchestration pipelines.
4. **File structure mirrors existing patterns** — types colocated, barrel exports, routes separate.
5. **Tests follow mock-generate pattern** from `runtime.test.ts` — fastest to write, no keystore/fetch overhead.

---

## Task List

### Phase 1: Multi-Agent Orchestration (#12-#14)
- [ ] **#12 Sequential Pipeline** — `server/agents/pipelines/sequential.ts` (~80 loc) · tests (~20)
- [ ] **#13 Manager-Worker** — `server/agents/pipelines/manager-worker.ts` (~120 loc) · tests (~25)
- [ ] **#14 Swarm (Mixture of Agents)** — `server/agents/pipelines/swarm.ts` (~100 loc) · tests (~25)

### Checkpoint 1: Orchestration
- [ ] Tests pass, build clean

### Phase 2: Subagent System (#15-#18)
- [ ] **#15 Subagent Spawning** + **#17 Orphan Recovery** — `server/agents/subagent/spawn.ts` (~180 loc) · tests (~35)
- [ ] **#16 Subagent Depth Control** — `server/agents/subagent/config.ts` (~60 loc)
- [ ] **#18 Subagent Steering** — `server/agents/subagent/steering.ts` (~80 loc) · tests (~15)

### Checkpoint 2: Subagent System
- [ ] Tests pass, build clean

### Phase 3: Context Management (#19-#21)
- [ ] **#19 Context Assembly** — `server/agents/context/assembly.ts` (~100 loc) · tests (~20)
- [ ] **#20 Context Maintenance** — `server/agents/context/maintenance.ts` (~80 loc) · tests (~15)
- [ ] **#21 Context Compression** — `server/agents/context/compression.ts` (~100 loc) · tests (~20)

### Checkpoint 3: Context Management
- [ ] All tests pass
- [ ] All barrel exports wired

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Swarm requires multiple simultaneous LLM calls | Med — cost during testing | Tests mock `generate()`, never call real API |
| Subagent orphan/deadlock scenarios | High — infinite loops | Depth control config, timeout on every sub-spawn |
| Context token math across different models | Low — simple estimation | Use character-count heuristic (4:1 char:token) |

## Files Likely Created

```
server/agents/pipelines/
├── sequential.ts
├── manager-worker.ts
├── swarm.ts
└── __tests__/
    ├── sequential.test.ts
    ├── manager-worker.test.ts
    └── swarm.test.ts

server/agents/subagent/
├── spawn.ts          (includes orphan recovery)
├── config.ts
├── steering.ts
└── __tests__/
    ├── spawn.test.ts
    ├── config.test.ts
    └── steering.test.ts

server/agents/context/
├── assembly.ts
├── maintenance.ts
├── compression.ts
└── __tests__/
    ├── assembly.test.ts
    ├── maintenance.test.ts
    └── compression.test.ts

server/routes/
├── pipelines.ts       (REST for #12-#14 — optional, may skip for speed)
├── subagent.ts        (REST for #15-#18)
└── context.ts         (REST for #19-#21)
```

## Open Questions
- Routes or just classes? Routes need server/index.ts wiring + more time. **Propose: classes first, routes as fast-follow.** Boss can decide.
