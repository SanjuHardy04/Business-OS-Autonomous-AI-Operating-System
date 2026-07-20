export const SealState = {
  Unsealed: 'unsealed',
  Sealed: 'sealed',
  Broken: 'broken',
} as const;

export type SealState = (typeof SealState)[keyof typeof SealState];

export interface ShieldPoint {
  name: string;
  file: string;
  mutationPoints: string[];
  shieldedFields?: string[];
}

export interface ShieldToken {
  hash: string;
  timestamp: number;
  sealedBy: string;
  modules: string[];
}

export interface ModuleSnapshot {
  moduleName: string;
  data: Record<string, unknown>;
}

export interface ShieldError {
  code: 'SHIELD_ACTIVE' | 'SHIELD_BROKEN' | 'INSUFFICIENT_AUTHORITY' | 'NOT_FOUND';
  message: string;
  module?: string;
  requiredLevel?: string;
  timestamp: number;
}

export const SHIELD_POINTS: ShieldPoint[] = [
  {
    name: 'permissions_config',
    file: 'server/mcp/permissions.ts',
    mutationPoints: [
      'setPermissionsConfig',
      'setAgentPermission',
      'removeAgentPermission',
      'clearAuditLog',
      'resetRateLimitWindows',
    ],
  },
  {
    name: 'tool_access',
    file: 'server/agents/security/tool-access.ts',
    mutationPoints: [
      'setToolAccessConfig',
      'updateToolAccessConfig',
      'setToolAccessPolicy',
      'removeToolAccessPolicy',
      'resetRateCounters',
    ],
  },
  {
    name: 'permission_manager',
    file: 'server/agents/security/permissions.ts',
    mutationPoints: [
      'defineRole',
      'assignRole',
      'removeRole',
      'removeAssignment',
      'clearCache',
    ],
  },
  {
    name: 'credential_manager',
    file: 'server/agents/security/credential-manager.ts',
    mutationPoints: [
      'addCredential',
      'removeCredential',
      'setPoolStrategy',
      'rotateCredential',
      'markExpired',
      'setRefreshCallback',
    ],
  },
  {
    name: 'dangerous_tool_guard',
    file: 'server/agents/security/dangerous-tools.ts',
    mutationPoints: ['setRules', 'addRule'],
  },
  {
    name: 'agent_config_store',
    file: 'server/agents/agent-config-store.ts',
    mutationPoints: ['save', 'delete', 'clear', 'reset'],
    shieldedFields: ['autonomyLevel', 'systemPrompt', 'apiKey', 'toolNames'],
  },
  {
    name: 'audit_trail',
    file: 'server/agents/security/audit-trail.ts',
    mutationPoints: ['clear', 'importChain'],
  },
  {
    name: 'governance_audit',
    file: 'server/governance/audit.ts',
    mutationPoints: ['clearAuditLog'],
  },
  {
    name: 'bridge',
    file: 'server/mcp/bridge.ts',
    mutationPoints: ['resetCircuitBreaker', 'setManifestStore', 'resetBridgeObservability'],
  },
  {
    name: 'sandbox_config',
    file: 'server/agents/security/sandbox-store.ts',
    mutationPoints: ['setSandboxConfig', 'resetStore'],
  },
];
