# S7 SSH Tunnel Management — Task List

## Phase 1: Foundation

### Task 1: Tunnel types + config schemas
**Description:** Create `tunnel-types.ts` with Zod schemas for tunnel config, tunnel record, tunnel status. Define TunnelMode (local/remote), TunnelStatus (starting/running/stopped/error), TunnelConfig, TunnelRecord, default config.

**Acceptance criteria:**
- [ ] TunnelConfigSchema validates port (1024-65535), host, agentId, mode, keyPath
- [ ] TunnelRecordSchema extends config with status, pid, startedAt, reconnectAttempts
- [ ] Default config with sensible values (port: 3001, mode: local)
- [ ] All types exported from barrel

**Files:** `server/tunnel/tunnel-types.ts`

**Scope:** Small

### Task 2: Tunnel store
**Description:** Create `tunnel-store.ts` with in-memory Map<agentId, TunnelRecord>. Manages create/update/get/list/delete operations with status transitions.

**Acceptance criteria:**
- [ ] `createTunnel()` stores a new tunnel record
- [ ] `updateTunnelStatus()` transitions status
- [ ] `getTunnel()` / `listTunnels()` / `deleteTunnel()` for CRUD
- [ ] `getTunnelCount()` / `getStats()` for monitoring
- [ ] Thread-safe via synchronous Map operations

**Files:** `server/tunnel/tunnel-store.ts`

**Scope:** Small

## Phase 2: Core Engine

### Task 3: SSH tunnel engine
**Description:** Create `tunnel-engine.ts` with the core SSH process management. Spawn `ssh -N -L` via child_process.spawn, monitor keepalive, auto-reconnect with exponential backoff, clean shutdown.

**Acceptance criteria:**
- [ ] `startTunnel(agentId, config)` spawns SSH, stores PID, returns status
- [ ] `stopTunnel(agentId)` kills SSH process, updates store
- [ ] `getTunnelStatus(agentId)` returns current state
- [ ] `listActiveTunnels()` returns all running tunnels
- [ ] `reconnectTunnel(agentId)` retries connection (up to 5 attempts)
- [ ] Auto-reconnect on process exit (detects exit code, waits backoff, re-spawns)
- [ ] Port conflict detection via TCP probe before spawn
- [ ] SSH availability check at engine init
- [ ] `isSshAvailable()` helper
- [ ] `cleanupAll()` for server shutdown

**Files:** `server/tunnel/tunnel-engine.ts`

**Scope:** Medium

## Checkpoint: Engine Complete
- [ ] All tunnel engine tests pass
- [ ] Store integration works

### Task 4: Tunnel engine tests
**Description:** Comprehensive unit tests covering best/worst/edge cases for the tunnel engine.

**Acceptance criteria:**
- [ ] Start tunnel writes record to store
- [ ] Start tunnel with port conflict returns error
- [ ] Stop tunnel removes record
- [ ] List returns correct count
- [ ] Reconnect increments attempt count
- [ ] Max reconnect attempts exhausted returns error
- [ ] No SSH available returns clear error
- [ ] Double start same agent replaces tunnel
- [ ] Stop non-existent tunnel returns error
- [ ] Cleanup clears all records

**Files:** `server/tunnel/__tests__/tunnel.test.ts`

**Scope:** Small

## Phase 3: Integration

### Task 5: Tunnel API routes
**Description:** Create `routes/tunnel.ts` with Hono REST endpoints. Mount in `server/index.ts` at `/api/tunnel`.

**Acceptance criteria:**
- [ ] GET /api/tunnel/list returns all tunnels
- [ ] POST /api/tunnel/open creates + starts tunnel (validates body with Zod)
- [ ] POST /api/tunnel/close/:agentId stops tunnel
- [ ] GET /api/tunnel/:agentId returns tunnel status
- [ ] GET /api/tunnel/health returns system health
- [ ] POST /api/tunnel/reconnect/:agentId triggers reconnect
- [ ] Routes mounted in server/index.ts
- [ ] Route tests: 8 tests covering all endpoints + error cases

**Files:** `server/routes/tunnel.ts`, `server/index.ts`, `server/routes/__tests__/tunnel.test.ts`

**Scope:** Medium

### Task 6: CLI integration + barrel exports
**Description:** Add `aethos tunnel <agentId> [--port n] [--key path]` command to the CLI registry. Add barrel exports from tunnel module.

**Acceptance criteria:**
- [ ] `tunnelCmd` registered in CLI registry with correct `CliCommand` interface
- [ ] Command parses agentId (positional), port (--port), key path (--key)
- [ ] Command calls engine startTunnel and displays status
- [ ] Tunnel types exported from barrel index
- [ ] CLI tests for tunnel command

**Files:** `cli/commands.ts`, `cli/__tests__/commands.test.ts`, `server/tunnel/index.ts`, `server/agents/index.ts`

**Scope:** Medium

## Checkpoint: Complete
- [ ] All 20+ tests pass
- [ ] Zero regressions in existing tests
- [ ] Routes mounted and verified
- [ ] CLI command functional
- [ ] Barrel exports synced
