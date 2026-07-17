# ADR-003: Horizontal Auto-scaling Engine

## Status
Accepted

## Date
2026-07-17

## Context
The Business OS runs multiple AI agents concurrently (orchestrators, department heads, workers). During peak hours, queue depths grow and agents become saturated. During off-peak hours, idle agents waste resources.

Requirements:
- Auto-scale agent concurrency pools based on demand (queue depth, response time, active runs)
- Scale to zero when idle to save cost
- Scale from zero when demand returns
- Cooldown periods to prevent thrashing

## Decision
Build a standalone auto-scaling engine at `deploy/scaling/auto-scaler.ts` that:
1. Accepts a Zod-validated configuration of scalable agent types with per-agent thresholds
2. Periodically evaluates three metrics: queue depth (primary), response time p95 (secondary), active runs (saturation check)
3. Produces scaling decisions using a pure decision function (`evaluateAgentScaling`)
4. Emits `ScalingEvent` objects via callbacks so downstream systems (AgentSwarm, AgentRuntime) can consume them
5. Tracks instance pool state internally and maintains a history of scaling events

### Scaling Rules
- **Scale up**: Queue depth exceeds threshold AND agent is saturated (active >= current instances)
- **Scale up (latency)**: Response time p95 exceeds threshold AND agent is saturated
- **Scale from zero**: Tasks queued but zero instances configured
- **Scale down**: Queue depth below threshold AND underutilized (active < current instances AND current > minimum)
- **Scale to zero**: Completely idle (0 queue, 0 active) for idle cooldown period
- **Maintain**: All other conditions

### Cooldowns
- Cooldown between scale-up events: 60s (configurable per agent)
- Cooldown between scale-down events: 60s (configurable per agent)
- Idle cooldown before scale-to-zero: 5 minutes (configurable globally)

## Alternatives Considered

### K8s HPA (already deployed in #87)
- Pros: Native Kubernetes, handles pod-level scaling
- Cons: Cannot see application-level metrics (queue depth per agent type), operates at pod granularity
- Rejected: Complementary — K8s HPA handles pod count, this handles agent concurrency within pods

### Bull/Redis-backed scaling
- Pros: Would enable cross-process scaling
- Cons: Adds Redis dependency, over-engineered for single-process MVP
- Rejected: Keep in-memory for now; add external queue broker when multi-process scaling is needed

### Manual scaling via config
- Pros: Simplest possible approach
- Cons: Requires human intervention, cannot react to load changes
- Rejected: Automation is the goal

## Consequences
- Auto-scaler is a decision engine only — actuation is handled by downstream event consumers
- Single-process scaling is the initial scope; multi-process scaling requires an external message broker
- Metrics are read from existing `AgentQueue` and subsystem metrics — no new instrumentation needed
- 33 unit tests cover all scaling scenarios

## Implementation
- **File**: `deploy/scaling/auto-scaler.ts`
- **Tests**: `deploy/scaling/__tests__/auto-scaler.test.ts`
- **PR**: #88 Horizontal Auto-scaling
