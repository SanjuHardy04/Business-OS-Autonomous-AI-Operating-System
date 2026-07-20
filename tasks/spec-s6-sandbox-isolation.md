# Spec: S6 — Sandbox Isolation

## Objective
Per-agent execution sandbox preventing one compromised agent from accessing other agents' data, escaping to the host filesystem, or exceeding resource limits. Tool execution is intercepted, validated, and constrained at the `ToolRegistry.execute()` and `agent-runtime.ts` boundaries.

**User story:** "A finance agent with `read_file('revenue_2024.csv')` can only see files under its sandbox directory. It cannot read `../../hr/salaries.csv`. If it spawns `curl http://internal-admin-panel/`, the call times out and gets logged. Agent B cannot see data that Agent A read."

## Tech Stack
- TypeScript 5 (existing)
- Zod (existing — `server/package.json`)
- Hono (existing — sandbox status/violation API routes)
- Bun (`bun test` for tests)
- Node.js `path` module (path resolution, traversal detection)
- Existing `server/agents/security/runner.ts` (shell injection, NUL detection, command validation)
- Existing `server/agents/security/ssrf.ts` (URL validation, private IP blocking)

## Commands
```
Build:    bun run build                     # (from server/)
Test:     bun test server/agents/security/__tests__/sandbox*.test.ts
          bun test server/routes/__tests__/sandbox*.test.ts
Lint:     npx tsc --noEmit                  # (from server/)
```

## Project Structure
```
server/agents/security/
├── sandbox-types.ts            # Zod schemas + TS types for SandboxConfig, SandboxContext, SandboxViolation
├── sandbox-fs.ts               # Filesystem isolation — path rewriting, traversal detection, quota enforcement
├── sandbox-process.ts          # Subprocess sandbox — timeout, env filtering, injection detection, output truncation
├── sandbox-data.ts             # Cross-agent data isolation — result tagging + runtime discard
├── sandbox.ts                  # Sandbox facade — unified executeInSandbox() composing fs + process + data isolation
├── sandbox-store.ts            # In-memory store for sandbox configs, violations, quota usage
├── __tests__/
│   ├── sandbox-fs.test.ts
│   ├── sandbox-process.test.ts
│   ├── sandbox-data.test.ts
│   └── sandbox.test.ts         # Integration tests for the facade

server/routes/
├── sandbox.ts                  # Hono routes: status, violations, config update
└── __tests__/
    └── sandbox.test.ts         # Route tests

server/agents/agent-runtime.ts  # Add sandbox intercept in run()/runStream()
server/agents/tool-registry.ts  # Add sandbox wrapper in execute()
server/agents/types.ts          # Add sandbox?: SandboxConfig to RunConfig
server/agents/index.ts          # Add barrel exports for sandbox modules
```

## Type Definitions (Zod)

```ts
export const SandboxConfigSchema = z.object({
  enabled: z.boolean().default(false),
  maxFileBytes: z.number().int().positive().default(10 * 1024 * 1024),   // 10MB
  maxProcessDurationMs: z.number().int().positive().default(30_000),     // 30s
  maxOutputBytes: z.number().int().positive().default(1 * 1024 * 1024),  // 1MB
  allowedEnvVars: z.array(z.string()).default([]),                       // whitelist of env vars
  blockPrivateNetwork: z.boolean().default(true),
  allowedDomains: z.array(z.string()).default([]),                       // domain allowlist for network
  quotaMaxBytes: z.number().int().positive().default(100 * 1024 * 1024), // 100MB per-agent quota
});
export type SandboxConfig = z.infer<typeof SandboxConfigSchema>;

// Attached to RunConfig
export interface RunConfig {
  // ... existing fields
  sandbox?: SandboxConfig;   // NEW — opt-in per-agent sandbox
}

export interface SandboxContext {
  agentId: string;
  sandboxRoot: string;        // resolved absolute path to <dataDir>/sandboxes/<agentId>/
  config: SandboxConfig;
}

export interface SandboxViolation {
  id: string;
  agentId: string;
  type: 'path_traversal' | 'injection' | 'timeout' | 'quota_exceeded' | 'cross_agent' | 'private_network';
  detail: string;
  toolName: string;
  timestamp: string;
}
```

## Path Traversal Detection

```ts
// sandbox-fs.ts
function isPathEscaped(requestedPath: string, sandboxRoot: string): boolean {
  // Resolve the requested path against the sandbox root
  const resolved = path.resolve(sandboxRoot, requestedPath);
  // If the resolved path doesn't start with sandboxRoot, it escaped
  if (!resolved.startsWith(sandboxRoot)) return true;
  // Also block paths with embedded NUL or traversal beyond boundary
  if (requestedPath.includes('\x00')) return true;
  return false;
}

function resolveSandboxPath(agentId: string, requestedPath: string): string {
  const sandboxRoot = getSandboxRoot(agentId);
  if (isPathEscaped(requestedPath, sandboxRoot)) {
    throw new SandboxViolationError('path_traversal', ...);
  }
  return path.resolve(sandboxRoot, requestedPath);
}
```

## Data Isolation via Tagged Results

```ts
// sandbox-data.ts
// ToolResult gets an optional sandboxTag field
export function tagResult(result: ToolResult, agentId: string): ToolResult {
  return { ...result, sandboxTag: agentId };
}

// agent-runtime.ts — after receiving tool results, discard mismatched tags
function filterSandboxedResults(results: ToolResult[], agentId: string): ToolResult[] {
  return results.filter(r => !r.sandboxTag || r.sandboxTag === agentId);
}
```

## Sandbox Facade

```ts
// sandbox.ts — single entry point wrapping all three isolation layers
export class Sandbox {
  constructor(private context: SandboxContext) {}

  async executeInSandbox(
    tool: Tool,
    args: Record<string, unknown>,
    execFn: () => Promise<unknown>,
  ): Promise<unknown> {
    // 1. Pre-execution: validate args against sandbox rules
    //    - If filesystem tool: resolve path, check traversal + quota
    //    - If process tool: validate command, check injection + timeout
    //    - If network tool: validate URL, check private IP (via ssrf.ts)
    // 2. Execute wrapped function with timeout
    // 3. Post-execution: tag result, enforce output size, track quota
    // 4. Violations → audit log via audit-trail.ts
  }
}
```

## Code Style

Follow the existing Zod-first + class + singleton pattern:

```ts
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { path } from 'path';
import { validateRunnerInput, detectShellInjection } from './runner';

export class SandboxFS {
  constructor(private context: SandboxContext) {}
  resolvePath(requestedPath: string): string { /* ... */ }
  checkQuota(bytes: number): void { /* ... */ }
  trackUsage(bytes: number): void { /* ... */ }
}

export class SandboxProcess {
  constructor(private context: SandboxContext) {}
  async execute(command: string, args: string[]): Promise<{ stdout: string; stderr: string }> { /* ... */ }
  filterEnv(): Record<string, string> { /* ... */ }
}
```

## Testing Strategy
- **Framework:** `bun:test` for unit, `vitest` for route tests
- **Coverage:** Path traversal (normal path ok, `..` escape blocked, absolute path blocked, NUL rejected), filesystem isolation (agent A can't read agent B's files, write within quota, quota exceeded rejected), process sandbox (timeout enforced, env vars filtered, injection blocked, output truncated), data isolation (mismatched tag discarded, no tag passes through), facade integration (all three layers compose correctly)
- **Mocking:** Use `fs.mkdtempSync` for real filesystem in tests (not mock fs)
- **Location:** `__tests__/` next to source files

## Boundaries
- **Always:** Zod-validate every config; path-traversal block always-on even if sandbox disabled (defense in depth); tag tool results; log violations to audit trail
- **Ask first:** Adding Docker-level isolation (separate project); changing the `RunConfig` shape; adding filesystem copy-on-write for shared files
- **Never:** `eval()` or dynamic code execution; storing agent conversation data in sandbox store; mutable global state in sandbox modules

## Success Criteria
- [ ] SandboxConfigSchema defined with Zod + all fields
- [ ] Path traversal detection blocks `..`, absolute paths, NUL bytes
- [ ] Per-agent sandbox directories created on first tool call
- [ ] File tool wrapping: `read_file`, `write_file`, `list_files`, `delete_file` sandboxed
- [ ] Quota enforcement rejects writes beyond per-agent limit
- [ ] Process sandbox enforces timeout, filters env, detects injection
- [ ] Cross-agent data isolation: results tagged + mismatched tags discarded
- [ ] `RunConfig.sandbox` field — opt-in, backward compatible
- [ ] `ToolRegistry.execute()` wraps with sandbox when configured
- [ ] `agent-runtime.ts` `run()`/`runStream()` pass sandbox context
- [ ] Sandbox violations logged via `audit-trail.ts`
- [ ] REST endpoints: status, violations, config update
- [ ] Sandbox exports from `server/agents/index.ts`
- [ ] 0 pre-existing test regressions
- [ ] All unit + route tests pass

## Open Questions
None — spec derived from S6 TODO description + codebase research.
