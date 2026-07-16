# #34 Tool Allowlists/Denylists — Spec

## Problem
3 separate access control layers (MCP permissions, tool descriptors, ToolRegistry categories) but **no unified per-agent tool access policy**. `AgentConfig.toolNames` exists but is never enforced. A local `ToolRegistry.execute()` has no permission check.

## Solution: `server/agents/security/tool-access.ts`

### Types (Zod)
- `ToolAccessPolicy` — per-agent: `allowedTools: string[]`, `blockedTools: string[]`, `allowedCategories: string[]`, `blockedCategories: string[]`, `allowedRiskLevels: RiskLevel[]`, `maxCallsPerMinute: number`
- `ToolAccessConfig` — `policies: ToolAccessPolicy[]`, `defaultPolicy: Partial<ToolAccessPolicy>`, `auditLogEnabled: boolean`

### Exports
1. `getToolAccessPolicy(agentId): ToolAccessPolicy` — with default fallback
2. `setToolAccessPolicy(agentId, policy): ToolAccessPolicy` — set/update
3. `removeToolAccessPolicy(agentId): void`
4. `checkToolAccess(agentId, toolName, opts?): { allowed: boolean; reason?: string }` — unified enforcement (allowlist > blocklist > category > risk > rate)
5. `enforceToolAccess(agentId, toolName, tool): void` — throws on denied (for ToolRegistry.execute())
6. `getToolAccessConfig(): ToolAccessConfig` / `updateToolAccessConfig(partial): ToolAccessConfig`
7. `seedDefaultPolicies(): void`

### Enforcement Order (in checkToolAccess)
1. If agent has `allowedTools` non-empty → tool MUST be in list (explicit allow)
2. If tool in `blockedTools` → deny
3. If `allowedCategories` non-empty → tool's category MUST be in list
4. If tool's category in `blockedCategories` → deny
5. If `allowedRiskLevels` non-empty → tool's riskLevel MUST be in list
6. Check rate limit (maxCallsPerMinute)
7. If all pass → allow

### Integration
- `ToolRegistry.execute()` calls `enforceToolAccess()` before running
- `AgentConfig.toolNames` syncs into `ToolAccessPolicy.allowedTools` at agent creation time
- API routes at `server/routes/tool-access.ts` (CRUD + check + health)

### Store
- File-backed JSON at `~/.business-os/security/tool-access.json`
- Uses BaseFileStore pattern (read/write/atomic write)
- In-memory fallback if disk unavailable

### Tests (~35)
- Policy CRUD: get default, set, update, remove, missing agent
- Enforcement: allow (explicit, by category, by risk), block (by name, by category), excludes-inherited
- Rate limiting: min/max, per-agent counters
- Store: persistence, fallback, corruption recovery
- Integration with ToolRegistry: execute with/without policy
- Edge cases: empty allowedTools, empty blockedTools, agent config sync, seed defaults
