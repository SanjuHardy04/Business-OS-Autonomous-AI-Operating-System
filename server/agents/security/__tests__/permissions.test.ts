import { describe, it, expect } from 'bun:test';
import { PermissionManager, seedDefaultRoles } from '../permissions';

describe('PermissionManager', () => {
  it('creates instance with no roles', () => {
    const pm = new PermissionManager();
    expect(pm.listRoles()).toEqual([]);
    expect(pm.listAssignments()).toEqual([]);
  });

  it('defineRole stores and returns role', () => {
    const pm = new PermissionManager();
    pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
    expect(pm.getRole('admin')).toBeDefined();
    expect(pm.getRole('admin')!.name).toBe('admin');
  });

  it('defineRoles stores multiple roles', () => {
    const pm = new PermissionManager();
    pm.defineRoles([
      { name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] },
      { name: 'auditor', permissions: [{ target: '*', actions: ['read'], effect: 'allow' }] },
    ]);
    expect(pm.listRoles().length).toBe(2);
  });

  it('removeRole removes existing role', () => {
    const pm = new PermissionManager();
    pm.defineRole({ name: 'admin', permissions: [] });
    expect(pm.removeRole('admin')).toBe(true);
    expect(pm.getRole('admin')).toBeUndefined();
  });

  it('removeRole returns false for missing role', () => {
    const pm = new PermissionManager();
    expect(pm.removeRole('nonexistent')).toBe(false);
  });

  it('assignRole stores agent assignment', () => {
    const pm = new PermissionManager();
    pm.assignRole('ceo-ai', 'admin');
    const a = pm.getAssignment('ceo-ai');
    expect(a).toBeDefined();
    expect(a!.roles).toContain('admin');
  });

  it('assignRole deduplicates roles', () => {
    const pm = new PermissionManager();
    pm.assignRole('agent-x', 'admin', 'admin', 'operator');
    expect(pm.getAssignment('agent-x')!.roles).toEqual(['admin', 'operator']);
  });

  it('removeAssignment removes agent', () => {
    const pm = new PermissionManager();
    pm.assignRole('agent-x', 'admin');
    expect(pm.removeAssignment('agent-x')).toBe(true);
    expect(pm.getAssignment('agent-x')).toBeUndefined();
  });

  it('removeAssignment returns false for missing', () => {
    const pm = new PermissionManager();
    expect(pm.removeAssignment('missing')).toBe(false);
  });

  describe('getEffectiveRoles', () => {
    it('returns empty for unassigned agent', () => {
      const pm = new PermissionManager();
      expect(pm.getEffectiveRoles('missing')).toEqual([]);
    });

    it('returns direct roles', () => {
      const pm = new PermissionManager();
      pm.assignRole('a1', 'analyst');
      expect(pm.getEffectiveRoles('a1')).toContain('analyst');
    });

    it('resolves parent hierarchy', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'base', permissions: [] });
      pm.defineRole({ name: 'child', parents: ['base'], permissions: [] });
      pm.defineRole({ name: 'grandchild', parents: ['child'], permissions: [] });
      pm.assignRole('a1', 'grandchild');
      const roles = pm.getEffectiveRoles('a1');
      expect(roles).toContain('grandchild');
      expect(roles).toContain('child');
      expect(roles).toContain('base');
    });

    it('handles diamond inheritance', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'base', permissions: [] });
      pm.defineRole({ name: 'a', parents: ['base'], permissions: [] });
      pm.defineRole({ name: 'b', parents: ['base'], permissions: [] });
      pm.defineRole({ name: 'combined', parents: ['a', 'b'], permissions: [] });
      pm.assignRole('a1', 'combined');
      const roles = pm.getEffectiveRoles('a1');
      expect(roles.filter(r => r === 'base').length).toBe(1);
    });
  });

  describe('checkPermission', () => {
    it('denies agent with no roles', () => {
      const pm = new PermissionManager();
      const result = pm.checkPermission('no-role-agent', 'search_web', 'execute');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('no roles');
    });

    it('allows exact match on wildcard rule', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('admin-agent', 'admin');
      expect(pm.checkPermission('admin-agent', 'anything', 'execute').allowed).toBe(true);
    });

    it('allows wildcard pattern match', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'reader', permissions: [{ target: 'read_*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('agent-r', 'reader');
      expect(pm.checkPermission('agent-r', 'read_file', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('agent-r', 'read_data', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('agent-r', 'write_file', 'execute').allowed).toBe(false);
    });

    it('deny overrides allow', () => {
      const pm = new PermissionManager();
      pm.defineRole({
        name: 'restricted-admin',
        permissions: [
          { target: '*', actions: ['execute'], effect: 'allow' },
          { target: 'delete_database', actions: ['execute'], effect: 'deny' },
        ],
      });
      pm.assignRole('agent-x', 'restricted-admin');
      expect(pm.checkPermission('agent-x', 'search_web', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('agent-x', 'delete_database', 'execute').allowed).toBe(false);
    });

    it('checks specific actions', () => {
      const pm = new PermissionManager();
      pm.defineRole({
        name: 'file-manager',
        permissions: [
          { target: 'file_*', actions: ['read', 'update'], effect: 'allow' },
        ],
      });
      pm.assignRole('agent-f', 'file-manager');
      expect(pm.checkPermission('agent-f', 'file_read', 'read').allowed).toBe(true);
      expect(pm.checkPermission('agent-f', 'file_read', 'update').allowed).toBe(true);
      expect(pm.checkPermission('agent-f', 'file_read', 'delete').allowed).toBe(false);
    });

    it('caches decisions', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('cached-agent', 'admin');
      const first = pm.checkPermission('cached-agent', 'test_tool', 'execute');
      const second = pm.checkPermission('cached-agent', 'test_tool', 'execute');
      expect(first).toBe(second);
    });

    it('clears cache on role change', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('agent-x', 'admin');
      pm.checkPermission('agent-x', 'tool', 'execute');
      pm.removeRole('admin');
      const after = pm.checkPermission('agent-x', 'tool', 'execute');
      expect(after.allowed).toBe(false);
    });
  });

  describe('checkAny', () => {
    it('returns allow if any action is allowed', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'reader', permissions: [{ target: 'doc', actions: ['read'], effect: 'allow' }] });
      pm.assignRole('agent-r', 'reader');
      expect(pm.checkAny('agent-r', 'doc').allowed).toBe(true);
    });

    it('returns deny if no action is allowed', () => {
      const pm = new PermissionManager();
      expect(pm.checkAny('unassigned', 'anything').allowed).toBe(false);
    });
  });

  describe('enforce', () => {
    it('throws on denied permission', () => {
      const pm = new PermissionManager();
      expect(() => pm.enforce('unassigned', 'tool', 'execute')).toThrow('Permission denied');
    });

    it('passes on allowed permission', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('admin-agent', 'admin');
      expect(() => pm.enforce('admin-agent', 'tool', 'execute')).not.toThrow();
    });
  });

  describe('clearCache', () => {
    it('clears all cached decisions', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [{ target: '*', actions: ['execute'], effect: 'allow' }] });
      pm.assignRole('agent-x', 'admin');
      pm.checkPermission('agent-x', 'test', 'execute');
      pm.clearCache();
      expect(pm['decisionCache'].size).toBe(0);
    });
  });

  describe('health', () => {
    it('returns role and assignment counts', () => {
      const pm = new PermissionManager();
      pm.defineRole({ name: 'admin', permissions: [] });
      pm.assignRole('a1', 'admin');
      const h = pm.health();
      expect(h.roles).toBe(1);
      expect(h.assignments).toBe(1);
    });
  });

  describe('seedDefaultRoles', () => {
    it('seeds auditor, analyst, operator, admin roles', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      expect(pm.getRole('auditor')).toBeDefined();
      expect(pm.getRole('analyst')).toBeDefined();
      expect(pm.getRole('operator')).toBeDefined();
      expect(pm.getRole('admin')).toBeDefined();
    });

    it('analyst inherits auditor read permission', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      pm.assignRole('junior', 'analyst');
      expect(pm.checkPermission('junior', 'search_web', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('junior', 'any_doc', 'read').allowed).toBe(true);
    });

    it('analyst denied delete operations', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      pm.assignRole('junior', 'analyst');
      expect(pm.checkPermission('junior', 'delete_file', 'execute').allowed).toBe(false);
      expect(pm.checkPermission('junior', 'send_email', 'execute').allowed).toBe(false);
    });

    it('operator inherits analyst and can write', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      pm.assignRole('ops', 'operator');
      expect(pm.checkPermission('ops', 'write_file', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('ops', 'read_file', 'execute').allowed).toBe(true);
    });

    it('operator inherits analyst deny on send_*', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      pm.assignRole('ops', 'operator');
      expect(pm.checkPermission('ops', 'send_email', 'execute').allowed).toBe(false);
      expect(pm.checkPermission('ops', 'send_slack', 'execute').allowed).toBe(false);
    });

    it('admin has broad access but blocked on dangerous tools', () => {
      const pm = new PermissionManager();
      seedDefaultRoles(pm);
      pm.assignRole('big-admin', 'admin');
      expect(pm.checkPermission('big-admin', 'anything', 'execute').allowed).toBe(true);
      expect(pm.checkPermission('big-admin', 'delete_database', 'execute').allowed).toBe(false);
      expect(pm.checkPermission('big-admin', 'shutdown_server', 'execute').allowed).toBe(false);
      expect(pm.checkPermission('big-admin', 'rm_rf', 'execute').allowed).toBe(false);
    });
  });
});
