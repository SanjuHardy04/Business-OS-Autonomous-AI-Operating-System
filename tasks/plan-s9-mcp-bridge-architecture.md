# Plan: S9 MCP Bridge Architecture

## Component Dependency Graph

```
BUILD ORDER (bottom-up, independent first)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Layer 1 — Independent primitives (parallel)
├── Step 4: circuit-breaker.ts          ← NEW, no deps
├── Step 5: tool versioning             ← types.ts + client.ts
├── Step 6: stdio transport             ← client.ts only
└── Step 1: rate limit enforcement      ← permissions.ts only

Layer 2 — Permission unification (depends on Layer 1 Step 1)
└── Step 2: merge tool-access → permissions → unified permission layer

Layer 3 — Bridge pipeline (depends on Layers 1 + 2)
├── Step 3a: bridge.ts pipeline orchestrator ← consumes circuit breaker, unified perms, versioning
└── Step 3b: wire AgentManifest.mcp into bridge
    └── Step 3c: server.ts executeToolCall() delegates to bridge

Layer 4 — Observability on top (depends on Layer 3)
└── Step 7: OTel spans + metrics in bridge, registry, client
```

## Implementation Order

### Layer 1 (parallel — 4 independent streams)

| Step | What | Files | Est. |
|------|------|-------|------|
| 4 | Circuit breaker — CLOSED/HALF_OPEN/OPEN state machine, call(), recordSuccess/Failure | `circuit-breaker.ts` | small |
| 5 | Tool versioning — `toolVersion` on `McpTool`, version field in initialize payload | `types.ts`, `client.ts` | small |
| 7 | STDIO transport — spawn child process, JSON-RPC over stdin/stdout | `client.ts` | medium |
| 1 | Rate limit enforcement — wire `maxCallsPerMinute` into `checkToolAllowed()` | `permissions.ts` | small |

### Layer 2 (single step)

| Step | What | Files | Est. |
|------|------|-------|------|
| 2 | Merge `tool-access.ts` → permissions — add `allowedCategories`, `blockedCategories`, `allowedRiskLevels` to `AgentPermission` | `permissions.ts`, `types.ts`, `tool-access.ts` | medium |

### Layer 3 (sequenced)

| Step | What | Files | Est. |
|------|------|-------|------|
| 3a | `bridge.ts` pipeline orchestrator — 6 ordered stages | `bridge.ts` (new) | medium |
| 3b | Wire AgentManifest.mcp config into bridge stage | `bridge.ts`, `manifest-types.ts` | small |
| 3c | `server.ts executeToolCall()` → delegates to `Bridge.execute()` | `server.ts` | small |

### Layer 4 (last)

| Step | What | Files | Est. |
|------|------|-------|------|
| 6 | OTel spans + metrics for bridge calls, registry health, client calls | `bridge.ts`, `registry.ts`, `client.ts` | medium |

## Risks & Mitigations

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| Breaking existing callers during permission merge | Medium | Keep `tool-access.ts` as thin re-export wrapper pointing to unified permissions — no callers break |
| Circuit breaker false positives on transient errors | Medium | Threshold configurable (default 5), reset timeout 30s |
| STDIO subprocess lifecycle leaks | Low | `disconnectFromServer()` kills child process; test covers cleanup |
| OTel dependency not wired properly | Low | Already in package.json + import pattern exists in codebase |
| Rate limit window drift | Low | Uses wall clock, not setInterval — no drift possible |

## Verification Checkpoints

1. **After Layer 1:** `bun test server/mcp/circuit-breaker.test.ts` + existing MCP tests pass
2. **After Layer 2:** `bun test server/mcp/permissions.test.ts` with rate-limit scenarios pass; tool-access tests still pass via re-export
3. **After Layer 3:** `bun test server/mcp/bridge.test.ts` pipeline integration passes; `bun test server/mcp/` all-green
4. **After Layer 4:** OTel spans visible in test exporter; `bun test server/` no regressions
5. **Final:** `npm run lint` (tsc) passes clean
