# Tasks: S9 MCP Bridge Architecture

---

## Layer 1 — Independent Primitives (parallelizable)

- [ ] Task 1: Circuit breaker state machine
  - Acceptance: `CircuitBreaker` class with CLOSED/HALF_OPEN/OPEN transitions; `call()` wraps an async fn and rejects instantly when OPEN; N consecutive failures → OPEN; timeout → HALF_OPEN; success in HALF_OPEN → CLOSED
  - Verify: `bun test server/mcp/__tests__/circuit-breaker.test.ts` — all 6 transition scenarios pass
  - Files: `server/mcp/circuit-breaker.ts` (new), `server/mcp/__tests__/circuit-breaker.test.ts` (new)

- [ ] Task 2: Tool versioning
  - Acceptance: `McpTool.toolVersion?: string` added; initialize payload sends `clientVersion`; serverInfo includes version
  - Verify: `bun test server/mcp/types.test.ts` — schema validates version field; existing client tests pass
  - Files: `server/mcp/types.ts`, `server/mcp/client.ts`

- [ ] Task 3: STDIO transport
  - Acceptance: `client.ts` spawns child process for stdio transport; writes JSON-RPC to stdin; reads from stdout; `disconnectFromServer()` kills subprocess
  - Verify: `bun test server/mcp/client.test.ts` — stdio connect/disconnect/call scenarios pass
  - Files: `server/mcp/client.ts`, `server/mcp/__tests__/client.test.ts`

- [ ] Task 4: Wire rate limiting into permissions
  - Acceptance: `checkToolAllowed()` enforces `AgentPermission.maxCallsPerMinute` via sliding-window counter; exceeding returns `{ allowed: false, reason: "rate limit exceeded" }`
  - Verify: `bun test server/mcp/permissions.test.ts` — rate limit hit/miss/boundary scenarios pass
  - Files: `server/mcp/permissions.ts`, `server/mcp/__tests__/permissions.test.ts`

---

## Layer 2 — Permission Unification

- [ ] Task 5: Merge tool-access.ts into permissions.ts
  - Acceptance: `AgentPermission` gains `allowedCategories`, `blockedCategories`, `allowedRiskLevels` fields; `checkToolAllowed()` evaluates category/risk filters; `tool-access.ts` becomes thin re-export wrapper (`export * from '../mcp/permissions'`)
  - Verify: `bun test server/mcp/permissions.test.ts` — category/risk scenarios pass; `bun test server/agents/security/tool-access.test.ts` — re-export tests pass
  - Files: `server/mcp/types.ts`, `server/mcp/permissions.ts`, `server/agents/security/tool-access.ts`

---

## Layer 3 — Bridge Pipeline

- [ ] Task 6: Bridge pipeline orchestrator
  - Acceptance: `Bridge` class with ordered stage execution (security → agent manifest → permissions → rate limit → circuit breaker → dispatch); `execute()` returns unified `{ success, content?, error?, durationMs }`
  - Verify: `bun test server/mcp/__tests__/bridge.test.ts` — all 6 stages execute in order; pipeline short-circuits on first failure; stage failure returns correct reason
  - Files: `server/mcp/bridge.ts` (new), `server/mcp/__tests__/bridge.test.ts` (new)

- [ ] Task 7: Wire AgentManifest.mcp config into bridge
  - Acceptance: Bridge stage reads `AgentManifest.mcp.{enabled, allowedServers, blockedTools}` from the calling agent's manifest; agents with `mcp.enabled: false` are rejected; `allowedServers`/`blockedTools` filter before dispatch
  - Verify: `bun test server/mcp/__tests__/bridge.test.ts` — agent manifest stage rejects blocked servers/tools; passes existing tests
  - Files: `server/mcp/bridge.ts`

- [ ] Task 8: server.ts executeToolCall() delegates to bridge
  - Acceptance: `executeToolCall()` routes through `Bridge.execute()` instead of calling `checkToolAllowed()` + `clientCallTool()` directly; `_local` dispatch still handled within bridge dispatch stage
  - Verify: `bun test server/mcp/server.test.ts` — all existing server tests pass; pipeline integration passes
  - Files: `server/mcp/server.ts`

---

## Layer 4 — Observability

- [ ] Task 9: OpenTelemetry spans + metrics
  - Acceptance: `bridge.ts` emits `mcp.bridge.check` span per stage + `mcp.tool.call` span per dispatch; `registry.ts` emits gauge for connected server count; `client.ts` emits `mcp.client.call` span with latency + status
  - Verify: `bun test server/mcp/__tests__/bridge.test.ts` — span exporter captures expected span names; `npm run lint` passes
  - Files: `server/mcp/bridge.ts`, `server/mcp/registry.ts`, `server/mcp/client.ts`

---

## Final Verification

- [ ] Task 10: Full regression check
  - Acceptance: All MCP tests pass; existing non-MCP tests pass; `npm run lint` (tsc) clean
  - Verify: `bun test server/mcp/ && bun test server/agents/security/ && npm run lint`
  - Files: none
