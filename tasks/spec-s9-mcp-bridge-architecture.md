# Spec: S9 MCP Bridge Architecture

## Objective
Build a dedicated bridge/gateway layer over the existing MCP infrastructure that unifies fragmented permission checks, wires dead rate limiting, adds circuit breaker resilience, tool versioning, observability, and stdio transport. Currently MCP tool calls flow through 3+ independent enforcement layers (`mcp/permissions.ts`, `agents/security/tool-access.ts`, `agent-manifests`) with no single pipeline — and `AgentPermission.maxCallsPerMinute` is defined in the schema but never enforced. The bridge consolidates everything into one ordered pipeline.

User story: An agent calls `github_list_repos` → bridge checks (1) security blocklist, (2) agent manifest MCP config, (3) agent permission policy, (4) sliding-window rate limit, (5) circuit breaker state, (6) dispatch via local hub or remote MCP client with version negotiation → record latency + outcome as OpenTelemetry span → return result.

## Tech Stack
- Node.js 22+, Bun runtime
- TypeScript with Zod for all input validation
- Existing `mcp/server.ts`, `mcp/client.ts`, `mcp/permissions.ts`, `agents/security/tool-access.ts`
- OpenTelemetry already in deps (`@opentelemetry/api`, `@opentelemetry/sdk-trace-base`)
- No new npm dependencies

## Commands
```
Build:      npm run build
Test:       bun test server/mcp/ --cwd server
Test all:   bun test server/ --cwd server
Dev:        bun run server:bun
Type check: npm run lint
```

## Project Structure
```
server/mcp/
├── types.ts                     — Add toolVersion, CircuitBreakerState, StdioTransportConfig
├── server.ts                    — executeToolCall() calls new bridge pipeline instead of direct dispatch
├── client.ts                    — Add circuit breaker state machine, stdio transport, tool version negotiation
├── permissions.ts               — Wire rate limiting into checkToolAllowed(), merge tool-access.ts concepts
├── registry.ts                  — Add OTel metrics (connected gauge, call counter, latency histograms)
├── hot-reload.ts                — Graceful reconnect with exponential backoff (circuit-aware)
├── bridge.ts                    — NEW: unified pipeline orchestrator (auth → rate-limit → circuit → version → dispatch → metrics)
├── circuit-breaker.ts           — NEW: per-server state machine (CLOSED / HALF_OPEN / OPEN) with reset timer, failure threshold
├── __tests__/
│   ├── bridge.test.ts           — Pipeline integration tests
│   ├── circuit-breaker.test.ts  — State machine transitions
│   └── (existing tests updated for rate limit, versioning)

server/agents/security/
└── tool-access.ts               — Deprecated: functionality merged into mcp/permissions.ts + bridge.ts

server/agents/manifests/
└── manifest-types.ts            — Keep McpConfigSchema, but bridge.ts now reads it
```

## Code Style
```typescript
// Bridge pipeline — ordered, composable, each stage returns { passed, failReason }
interface BridgeStage {
  name: string;
  check(ctx: BridgeContext): { passed: boolean; failReason?: string };
}

// Circuit breaker — simple state machine
class CircuitBreaker {
  private state: 'CLOSED' | 'HALF_OPEN' | 'OPEN' = 'CLOSED';
  private failures = 0;
  private lastFailureTime = 0;
  private readonly threshold = 5;
  private readonly resetTimeoutMs = 30000;

  call<T>(fn: () => Promise<T>): Promise<T> { /* check state, execute or fail fast */ }
  private recordSuccess(): void { /* reset failures, transition to CLOSED */ }
  private recordFailure(): void { /* increment failures, transition to OPEN if threshold hit */ }
}

// Unified rate limit — single sliding window used by both permission and bridge layers
interface RateLimitState { timestamps: number[]; windowStart: number }
const rateLimitBuckets = new Map<string, RateLimitState>();
function checkRateLimit(agentId: string, maxPerMinute: number): boolean { ... }

// Tool version
interface McpTool {
  name: string;
  description: string;
  inputSchema: any;
  toolVersion?: string;  // NEW
}
```

## Testing Strategy
- Framework: Bun built-in (`bun:test`)
- New files: `bridge.test.ts`, `circuit-breaker.test.ts`
- Update existing: `permissions.test.ts` (rate limit enforcement), `server.test.ts` (pipeline path), `client.test.ts` (circuit breaker + stdio)
- Test scenarios: rate limit enforcement (hit/miss), circuit breaker transitions (3-state), pipeline stages ordered correctly, stdio connect/disconnect/call, tool version negotiation, all existing regression tests pass

## Boundaries
- **Always:** Validate every input with Zod, enforce rate limits before executing, check circuit breaker before dispatching, log all bridge decisions, record OTel spans for every call
- **Ask first:** Adding npm dependencies, changing transport protocol interface, removing existing permission layers without migration path
- **Never:** Bypass the bridge pipeline, skip rate limiting for any agent (including admin), allow direct `client.callTool()` without going through bridge

## Success Criteria
1. `Bridge` pipeline executes 6 ordered stages: security → agent manifest → permissions → rate limit → circuit breaker → dispatch
2. `AgentPermission.maxCallsPerMinute` is enforced in `checkToolAllowed()` — rate-limited calls return `{ allowed: false, reason: "rate limit exceeded" }`
3. `CircuitBreaker` transitions CLOSED → OPEN after N consecutive failures, OPEN → HALF_OPEN after timeout, HALF_OPEN → CLOSED on success
4. `McpTool.toolVersion` field added to schema, version string passed in MCP initialize handshake
5. `client.ts` supports STDIO transport (spawn process, read/write JSON-RPC over stdin/stdout)
6. OpenTelemetry spans emitted for every `callTool()` — `mcp.tool.call`, `mcp.bridge.check`, `mcp.circuit.state`
7. `tool-access.ts` merged into `mcp/permissions.ts` — both callers route through bridge pipeline
8. All existing MCP tests pass, zero regressions
