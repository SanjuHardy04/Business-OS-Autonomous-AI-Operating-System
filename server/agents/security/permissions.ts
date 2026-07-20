import { ShieldEngine } from '../../shields/shield-engine';

export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'execute';

export interface PermissionRule {
  target: string;
  actions: PermissionAction[];
  effect: 'allow' | 'deny';
}

export interface RoleDefinition {
  name: string;
  parents?: string[];
  permissions: PermissionRule[];
}

export interface AgentRoleAssignment {
  agentId: string;
  roles: string[];
}

export interface PermissionCheck {
  agentId: string;
  toolName: string;
  action: PermissionAction;
}

export interface PermissionDecision {
  allowed: boolean;
  reason: string;
  matchedRule?: string;
  viaRole?: string;
}

const ALL_ACTIONS: PermissionAction[] = ['create', 'read', 'update', 'delete', 'execute'];
const WILDCARD = '*';

function matchTarget(pattern: string, toolName: string): boolean {
  if (pattern === WILDCARD) return true;
  if (pattern.includes(WILDCARD)) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return regex.test(toolName);
  }
  return pattern === toolName;
}

function actionsContain(ruleActions: PermissionAction[], action: PermissionAction): boolean {
  return ruleActions.includes(action) || ruleActions.includes('execute' as PermissionAction);
}

export class PermissionManager {
  private roles = new Map<string, RoleDefinition>();
  private assignments = new Map<string, AgentRoleAssignment>();
  private decisionCache = new Map<string, PermissionDecision>();

  defineRole(role: RoleDefinition): this {
    ShieldEngine.getInstance().checkSeal();
    this.roles.set(role.name, role);
    this.decisionCache.clear();
    return this;
  }

  defineRoles(roles: RoleDefinition[]): this {
    for (const role of roles) this.defineRole(role);
    return this;
  }

  getRole(name: string): RoleDefinition | undefined {
    return this.roles.get(name);
  }

  removeRole(name: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    const removed = this.roles.delete(name);
    if (removed) this.decisionCache.clear();
    return removed;
  }

  assignRole(agentId: string, ...roles: string[]): this {
    ShieldEngine.getInstance().checkSeal();
    this.assignments.set(agentId, { agentId, roles: [...new Set(roles)] });
    this.decisionCache.clear();
    return this;
  }

  getAssignment(agentId: string): AgentRoleAssignment | undefined {
    return this.assignments.get(agentId);
  }

  removeAssignment(agentId: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    const removed = this.assignments.delete(agentId);
    if (removed) this.decisionCache.clear();
    return removed;
  }

  getEffectiveRoles(agentId: string): string[] {
    const assignment = this.assignments.get(agentId);
    if (!assignment) return [];
    const visited = new Set<string>();
    const queue = [...assignment.roles];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      const role = this.roles.get(current);
      if (role?.parents) {
        queue.push(...role.parents);
      }
    }
    return [...visited];
  }

  checkPermission(agentId: string, toolName: string, action: PermissionAction): PermissionDecision {
    const cacheKey = `${agentId}:${toolName}:${action}`;
    const cached = this.decisionCache.get(cacheKey);
    if (cached) return cached;

    const effectiveRoles = this.getEffectiveRoles(agentId);

    if (effectiveRoles.length === 0) {
      const decision: PermissionDecision = {
        allowed: false,
        reason: `Agent "${agentId}" has no roles assigned`,
      };
      this.decisionCache.set(cacheKey, decision);
      return decision;
    }

    let decision: PermissionDecision = {
      allowed: false,
      reason: `No matching rule for "${toolName}:${action}" in agent "${agentId}" roles`,
    };

    for (const roleName of effectiveRoles) {
      const role = this.roles.get(roleName);
      if (!role) continue;

      for (const rule of role.permissions) {
        if (!matchTarget(rule.target, toolName)) continue;
        if (!actionsContain(rule.actions, action)) continue;

        if (rule.effect === 'deny') {
          decision = {
            allowed: false,
            reason: `Denied by role "${roleName}": "${toolName}:${action}" blocked`,
            matchedRule: rule.target,
            viaRole: roleName,
          };
          this.decisionCache.set(cacheKey, decision);
          return decision;
        }

        decision = {
          allowed: true,
          reason: `Allowed by role "${roleName}"`,
          matchedRule: rule.target,
          viaRole: roleName,
        };
      }
    }

    this.decisionCache.set(cacheKey, decision);
    return decision;
  }

  checkAny(agentId: string, toolName: string): PermissionDecision {
    const denyAll: PermissionDecision = { allowed: false, reason: 'No execute action allowed' };
    let best: PermissionDecision = denyAll;

    for (const action of ALL_ACTIONS) {
      const result = this.checkPermission(agentId, toolName, action);
      if (result.allowed) return result;
      if (result.reason) best = result;
    }
    return best;
  }

  enforce(agentId: string, toolName: string, action: PermissionAction): void {
    const result = this.checkPermission(agentId, toolName, action);
    if (!result.allowed) {
      throw new Error(`Permission denied: ${result.reason}`);
    }
  }

  clearCache(): void {
    ShieldEngine.getInstance().checkSeal();
    this.decisionCache.clear();
  }

  listRoles(): RoleDefinition[] {
    return [...this.roles.values()];
  }

  listAssignments(): AgentRoleAssignment[] {
    return [...this.assignments.values()];
  }

  health(): Record<string, unknown> {
    return {
      roles: this.roles.size,
      assignments: this.assignments.size,
      cacheEntries: this.decisionCache.size,
    };
  }
}

export function seedDefaultRoles(manager: PermissionManager): void {
  manager.defineRoles([
    {
      name: 'auditor',
      permissions: [
        { target: '*', actions: ['read'], effect: 'allow' },
      ],
    },
    {
      name: 'analyst',
      parents: ['auditor'],
      permissions: [
        { target: 'search_web', actions: ['execute'], effect: 'allow' },
        { target: 'read_file', actions: ['execute'], effect: 'allow' },
        { target: 'list_files', actions: ['execute'], effect: 'allow' },
        { target: 'get_weather', actions: ['execute'], effect: 'allow' },
        { target: 'get_time', actions: ['execute'], effect: 'allow' },
        { target: 'calculate', actions: ['execute'], effect: 'allow' },
        { target: 'delete_*', actions: ['execute'], effect: 'deny' },
        { target: 'send_*', actions: ['execute'], effect: 'deny' },
        { target: 'drop_*', actions: ['execute'], effect: 'deny' },
        { target: 'truncate_*', actions: ['execute'], effect: 'deny' },
      ],
    },
    {
      name: 'operator',
      parents: ['analyst'],
      permissions: [
        { target: 'write_file', actions: ['execute'], effect: 'allow' },
        { target: 'update_*', actions: ['execute'], effect: 'allow' },
        { target: 'send_email', actions: ['execute'], effect: 'allow' },
        { target: 'send_slack', actions: ['execute'], effect: 'allow' },
        { target: 'create_*', actions: ['execute'], effect: 'allow' },
      ],
    },
    {
      name: 'admin',
      parents: ['operator'],
      permissions: [
        { target: '*', actions: ['execute'], effect: 'allow' },
        { target: 'delete_database', actions: ['execute'], effect: 'deny' },
        { target: 'drop_table', actions: ['execute'], effect: 'deny' },
        { target: 'truncate_table', actions: ['execute'], effect: 'deny' },
        { target: 'shutdown_server', actions: ['execute'], effect: 'deny' },
        { target: 'rm_rf', actions: ['execute'], effect: 'deny' },
      ],
    },
  ]);
}
