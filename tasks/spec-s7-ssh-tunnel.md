# Spec: S7 SSH Tunnel Management

## Objective
Provide a secure `aethos tunnel <agentId> --port <port>` command that opens an SSH tunnel from the user's local machine to an agent dashboard running on the server. No open firewall ports, no VPN required. The tunnel manages its own lifecycle — creation, keepalive, reconnection, and clean shutdown.

User story: `aethos tunnel ceo-ai --port 3001` → secure tunnel opens → user opens `http://localhost:3001` → CEO agent dashboard loads. Ctrl+C closes the tunnel.

## Tech Stack
- Node.js 22+, Bun runtime
- Hono web framework (existing)
- `child_process.spawn` for SSH process management
- Zod schemas for all input validation
- No new npm dependencies

## Commands
```
Build:      bun run build --cwd server
Test:       bun test server/tunnel/__tests__/ --cwd server
Test all:   bun test server/ --cwd server
Dev:        bun dev --cwd server
Type check: npx tsc --noEmit --project server/tsconfig.json
```

## Project Structure
```
server/tunnel/
├── tunnel-types.ts       — Zod schemas + TS types
├── tunnel-store.ts       — In-memory tunnel state management
├── tunnel-engine.ts      — SSH spawn + keepalive + reconnect
├── __tests__/
│   └── tunnel.test.ts    — Unit tests

server/routes/
└── tunnel.ts             — Hono REST endpoints

cli/commands.ts           — Add tunnelCmd
```

## Boundaries
- Always: validate with Zod at every input boundary, check SSH availability, detect port conflicts, clean up SSH processes on stop/error
- Ask first: adding npm dependencies for SSH, changing tunnel lifecycle model
- Never: store SSH passwords, hardcode ports, use `ssh2` node-gyp bindings, leave zombie SSH processes

## Success Criteria
1. `aethos tunnel agent-1 --port 9000` spawns SSH local port forward, returns status
2. GET /api/tunnel/list returns all active tunnels with agentId, status, port
3. GET /api/tunnel/agent-1 returns tunnel status
4. POST /api/tunnel/close/agent-1 stops tunnel, cleans up SSH process
5. SSH process crash triggers auto-reconnect (up to 5 attempts with backoff)
6. Port conflict detected before tunnel creation, returns clear error
7. Missing SSH in PATH returns clear error
8. Simultaneous open for same agent replaces old tunnel
9. GET /api/tunnel/health returns system health
10. All tests pass, zero regressions in existing tests
