# Implementation Plan: S7 SSH Tunnel Management

## Overview
Create an SSH tunnel management system that enables secure agent dashboard access without open firewall ports or VPNs. `aethos tunnel ceo-ai --port 3001` spawns an SSH process mapping localhost:port to the server-side agent dashboard, handles authentication via key-based SSH, monitors connection health with auto-reconnect, and cleanly tears down on stop.

## Architecture

```
CLI: aethos tunnel <agentId> [--port n] [--local-port n] [--host user@host]
  └── CliRegistry (cli/registry.ts)
        └── TunnelEngine (server/tunnel/tunnel-engine.ts)
              ├── TunnelStore (in-memory Map<agentId, TunnelRecord>)
              ├── spawn SSH child_process
              ├── monitor keepalive
              ├── auto-reconnect with backoff
              └── clean shutdown on stop/disconnect

Routes: /api/tunnel (server/routes/tunnel.ts)
  ├── GET  /list           → list all tunnels
  ├── POST /open            → create + start tunnel
  ├── POST /close/:agentId  → stop tunnel
  ├── GET  /:agentId        → tunnel status
  ├── GET  /health          → tunnel system health
  └── POST /reconnect/:agentId → force reconnect

Barrel: index.ts + server/index.ts
```

## Architecture Decisions

1. **child_process.spawn over ssh2 library** — The `ssh` CLI is universally available on Windows (PowerShell 7), Linux, and macOS. Using `spawn` with `ssh -N -L` avoids native binding issues that `ssh2` (node-gyp) causes cross-platform. No npm dependencies needed.

2. **AgentId as tunnel key** — One tunnel per agent. `agentId` is the unique key. Multiple tunnels to same agent replaces the old tunnel. Simpler than a separate tunnel ID system.

3. **SSH key from credential-manager or `~/.ssh/id_*`** — Try existing agent SSH keys from `~/.ssh/id_rsa`/`id_ed25519` first, then fall back to the credential-manager system. No password auth.

4. **Keepalive via `ServerAliveInterval=15` SSH option** — Built-in SSH keepalive at 15-second intervals. The Node side monitors the process `exit` event and attempts reconnection with exponential backoff (1s, 2s, 4s, 8s, max 30s) up to 5 retries.

5. **Windows compatibility** — SSH is available in Windows 10+ via OpenSSH Client (optional feature, pre-installed on Win11). Use `-L` port format `localhost:port:localhost:port` which works cross-platform. Key path uses `path.resolve(os.homedir(), '.ssh', 'id_rsa')`.

6. **Port conflict detection** — Before spawning SSH, bind a temporary TCP server to the target port and immediately close it. If bind fails, port is in use → error with clear message.

7. **Zod schemas at route boundaries** — All tunnel config (TunnelConfigSchema, TunnelRecordSchema) validated with Zod before the engine touches them. Follows existing codebase convention.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| SSH not installed | High — feature unusable | Check `ssh` in PATH at open time, return clear error |
| SSH connection drops mid-session | Medium — dashboard unreachable | Auto-reconnect with exponential backoff, log reconnection attempts |
| Port already in use | Low — cannot bind | Detect via TCP probe, report available port suggestion |
| Key-based auth fails | Medium — tunnel won't open | Provide config option for custom key path, fallback to default paths |
| Race condition on simultaneous open for same agent | Low — second overwrites first | `agentId` is unique key; second open auto-closes existing tunnel |
| Windows SSH not in PATH | Medium | Detect and suggest installing Windows OpenSSH Client |

## Open Questions
- Should tunnel persist across agent restarts? (Current design: no — tunnels are ephemeral, lost on server restart)
- Should we support remote forwarding (`-R`) in addition to local (`-L`)? (Current: local only)
