# Implementation Plan: S6 — Sandbox Isolation

## Objective
Per-agent execution sandbox that prevents one compromised agent from accessing another agent's data, escaping to the host filesystem, or exceeding resource limits. Wraps every tool call in a security boundary without disrupting the existing agent runtime flow.

## Architecture Decisions

1. **Sandbox wraps tool execution, not the AI call** — The AI provider call is stateless (prompt in, text out). The attack surface is tool execution: filesystem reads/writes, shell commands, network calls, and data returned to other agents. Sandbox intercepts at `ToolRegistry.execute()` and `agent-runtime.ts`'s `run()`/`runStream()`.

2. **Three isolation layers compose** — Filesystem (per-agent virtual FS via `sandbox-fs.ts`), subprocess (sandboxed shell via `sandbox-process.ts`), and data (cross-agent result isolation via `sandbox-data.ts`). A single `Sandbox` facade wraps all three with a unified `executeInSandbox()` entry point.

3. **No new process per call** — Creating a subprocess per tool call is too expensive. Instead use in-process filesystem virtualization via a minimal overlay (sandboxed path prefix + copy-on-write). For shell commands (`execute_command`, `run_script`), wrap in platform restrictions (timeout, env filtering, argument validation) without spawning Docker.

4. **Per-agent sandbox directory** — Each agent gets `<dataDir>/sandboxes/<agentId>/` as its visible root. Tools like `read_file`, `write_file`, `list_files` are rewritten to prepend this prefix. Escapes (e.g. `../../../etc/passwd`) are blocked by path traversal detection.

5. **Resource limits enforced at the sandbox facade** — CPU time (max wall clock per call), memory (approximate via heap snapshots), and filesystem quota (max bytes written) are checked before and after execution. Configurable per-agent via `RunConfig` extension.

6. **Cross-agent data isolation via tagged results** — Tool results carry a `sandboxTag` (agentId). The runtime discards results whose tag doesn't match the calling agent. This prevents one agent's `read_file` result from leaking to another agent's context.

7. **Backward-compatible opt-in** — Existing agents without a sandbox config continue working unchanged. Only agents with `sandbox?: SandboxConfig` in their RunConfig get wrapped. This matches the existing pattern (`maxIterations`, `maxToolErrors` are optional).

8. **Reuses existing security modules** — `runner.ts` (shell injection detection, NUL rejection, command validation) provides the base for `sandbox-process.ts`. `ssrf.ts` (URL validation, private IP blocking) provides the base for network sandboxing. These are composed, not duplicated.

## Vertical Slices

### Slice 1: Sandbox Core
- SandboxConfig type + Zod schema
- Path traversal detection (`isPathEscaped`, `resolveSandboxPath`)
- Per-agent sandbox directory management
- `SandboxContext` type carrying agentId + sandbox root
- Tests for path resolution and traversal blocking

### Slice 2: Filesystem Isolation
- `createSandboxFS(agentId, config)` — creates per-agent FS overlay
- File tool wrapping: `read_file`, `write_file`, `list_files`, `delete_file` rewritten to sandbox path
- Copy-on-write for shared reference files (read from shared, write to copy)
- Quota enforcement (max bytes per agent, per-call limits)
- Tests: isolated reads/writes, traversal blocked, quota exceeded

### Slice 3: Subprocess Sandbox
- `createSandboxProcess(agentId, config)` — wraps shell command execution
- Timeout (max wall clock per call, configurable via `sandbox.maxProcessDuration`)
- Environment variable filtering (strip `PATH`, `HOME`, `TOKEN`, `SECRET`, `KEY` patterns)
- Argument injection detection (reuses `runner.ts` `validateRunnerInput`, `detectShellInjection`)
- Output truncation (max bytes returned, configurable)
- Tests: timeout enforced, env filtered, injection blocked, output truncated

### Slice 4: Data Isolation + Runtime Wire-up
- Cross-agent result tagging — `toolResult.sandboxTag` field
- Runtime discard in `agent-runtime.ts` — results tagged for different agentId are dropped
- `ToolRegistry.execute()` sandbox wrapper — intercept + validate + sandbox before real execute
- `RunConfig.sandbox` field — optional `SandboxConfig`
- `agent-runtime.ts` `run()`/`runStream()` — pass sandbox context to tool execution
- Audit logging via `audit-trail.ts` — sandbox violations logged
- Tests: cross-agent isolation, runtime wire-up, audit integration

### Slice 5: API + Observability
- `GET /api/sandbox/status` — per-agent sandbox health, quota usage, violation count
- `GET /api/sandbox/violations?agentId=X` — violation history
- `POST /api/sandbox/config` — update per-agent sandbox config at runtime
- Export sandbox types + facade from `server/agents/index.ts`

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Filesystem virtualization adds latency | Medium | In-process path rewriting is O(1); no I/O overhead for non-file tools |
| Agents need shared temp files | Medium | Sandbox provides a `shared/` directory accessible to all agents within the same team |
| Docker escape via shell commands | Low | Slice 3 blocks shell metacharacters, env vars, and enforces strict timeouts; full Docker isolation is a follow-up |
| Existing agents break from sandboxing | Medium | Opt-in config; zero-change for agents without `sandbox` field |
| Memory limit enforcement is imprecise | Low | Use wall-clock + byte quotas which are precise; memory is advisory via Node.js `--max-old-space-size` |
