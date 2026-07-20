# S6 — Sandbox Isolation Task List

## Slice 1: Sandbox Core (Types + Path Traversal)

- [ ] Task 1: Create sandbox types + path traversal detection
  - Acceptance: `SandboxConfigSchema` with all fields (enabled, maxFileBytes, maxProcessDurationMs, maxOutputBytes, allowedEnvVars, blockPrivateNetwork, allowedDomains, quotaMaxBytes). `isPathEscaped()` rejects `..`, absolute paths outside sandbox root, NUL bytes. `resolveSandboxPath()` returns resolved safe path or throws. Per-agent sandbox root computed as `<dataDir>/sandboxes/<agentId>/`.
  - Verify: Tests pass — normal path resolves, `../etc/passwd` blocked, `/etc/passwd` blocked, NUL byte blocked.
  - Files: `server/agents/security/sandbox-types.ts`, `server/agents/security/sandbox-fs.ts` (path functions), `server/agents/security/__tests__/sandbox-fs.test.ts`

## Slice 2: Filesystem Isolation

- [ ] Task 2: Implement SandboxFS class + file tool wrapping
  - Acceptance: `SandboxFS` class with `resolvePath()`, `checkQuota()`, `trackUsage()`. File tools (`read_file`, `write_file`, `list_files`, `delete_file`) wrapped to operate within sandbox root. Quota enforcement rejects writes beyond limit. Copy-on-write for shared reference files.
  - Verify: Tests pass — isolated reads/writes within sandbox, cross-agent isolation (agent A can't read agent B's files), quota exceeded throws, quota tracks cumulative usage.
  - Files: Update `server/agents/security/sandbox-fs.ts`, `server/agents/security/__tests__/sandbox-fs.test.ts`

## Slice 3: Subprocess Sandbox

- [ ] Task 3: Implement SandboxProcess class
  - Acceptance: `SandboxProcess` class with `execute()` method. Timeout enforcement via `AbortController`. Environment variable filtering (strip sensitive patterns, keep only `allowedEnvVars`). Argument injection detection (reuses `runner.ts` `validateRunnerInput`, `detectShellInjection`). Output truncation to `maxOutputBytes`.
  - Verify: Tests pass — timeout kills long-running process, env vars filtered (PATH/HOME/TOKEN removed), injection detected (`$(...)`, `` `...` ``), output truncated to max bytes.
  - Files: `server/agents/security/sandbox-process.ts`, `server/agents/security/__tests__/sandbox-process.test.ts`

## Slice 4: Data Isolation + Runtime Wire-up

- [ ] Task 4: Implement cross-agent data isolation + sandbox facade
  - Acceptance: `Sandbox` facade composing fs + process + data isolation. `sandboxTag` field on ToolResult. `Sandbox.executeInSandbox()` wraps all three layers.
  - Verify: Integration tests pass — sandbox.fs tool calls resolved, process tool calls wrapped, results tagged, mismatched tags discarded.
  - Files: `server/agents/security/sandbox-data.ts`, `server/agents/security/sandbox.ts`, `server/agents/security/__tests__/sandbox-data.test.ts`, `server/agents/security/__tests__/sandbox.test.ts`

- [ ] Task 5: Wire sandbox into runtime + tool registry
  - Acceptance: `RunConfig.sandbox?: SandboxConfig` added. `ToolRegistry.execute()` creates Sandbox facade when config present, wraps real execute. `agent-runtime.ts` `run()` and `runStream()` pass sandbox config through. Cross-agent result filtering in loop. Audit trail integration for all violations.
  - Verify: Tests pass — agent with sandbox config has tool calls intercepted, agent without sandbox works unchanged, cross-agent result discard works, violations logged to audit trail.
  - Files: `server/agents/types.ts`, `server/agents/tool-registry.ts`, `server/agents/agent-runtime.ts`, `server/agents/security/__tests__/sandbox.test.ts` (integration), `server/agents/security/sandbox-store.ts`

## Slice 5: API + Observability

- [ ] Task 6: Create sandbox routes + mount + export
  - Acceptance: 3 Hono endpoints — `GET /api/sandbox/status` (per-agent sandbox health + quota + violation count), `GET /api/sandbox/violations?agentId=X` (violation history), `POST /api/sandbox/config` (update per-agent config). Route mounted in `server/index.ts`. Types exported from `server/agents/index.ts`.
  - Verify: Route tests pass, `bun test` all pass, index exports present.
  - Files: `server/routes/sandbox.ts`, `server/routes/__tests__/sandbox.test.ts`, `server/index.ts`, `server/agents/index.ts`

## Checkpoints

- [ ] Checkpoint 1 (after Slice 2): Filesystem isolation tests pass — path traversal blocked, quota enforced, cross-agent isolation verified
- [ ] Checkpoint 2 (after Slice 3): Process sandbox tests pass — timeout, env filtering, injection detection, output truncation
- [ ] Checkpoint 3 (after Slice 4): Integration tests pass — full sandbox roundtrip: config → tool call → sandbox intercept → result tagging → runtime discard
- [ ] Checkpoint 4 (after Slice 5): All tests pass, API responds, no pre-existing regressions
