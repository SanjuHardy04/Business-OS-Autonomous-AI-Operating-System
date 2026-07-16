import { describe, it, expect } from 'bun:test';
import { DangerousToolGuard } from '../dangerous-tools';

describe('DangerousToolGuard', () => {
  describe('construct', () => {
    it('creates with default rules', () => {
      const guard = new DangerousToolGuard();
      const rules = guard.getRules();
      expect(rules.length).toBeGreaterThanOrEqual(15);
      expect(rules.some(r => r.pattern === 'delete_*')).toBe(true);
      expect(rules.some(r => r.pattern === 'payment_*')).toBe(true);
    });

    it('accepts custom config', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: 10000, autoBlockOnTimeout: false });
      const r = guard.assessTool('delete_order');
      expect(r.requiresApproval).toBe(true);
    });
  });

  describe('assessTool', () => {
    const guard = new DangerousToolGuard();

    it('flags delete_* as high risk requiring approval', () => {
      const r = guard.assessTool('delete_order');
      expect(r.safe).toBe(false);
      expect(r.riskLevel).toBe('high');
      expect(r.requiresApproval).toBe(true);
      expect(r.matchedRule).toBe('delete_*');
      expect(r.reason).toContain('delete');
    });

    it('flags drop_* as critical', () => {
      const r = guard.assessTool('drop_table');
      expect(r.riskLevel).toBe('critical');
      expect(r.requiresApproval).toBe(true);
    });

    it('flags rm_rf as critical', () => {
      const r = guard.assessTool('rm_rf');
      expect(r.riskLevel).toBe('critical');
      expect(r.requiresApproval).toBe(true);
    });

    it('flags payment_* as critical', () => {
      const r = guard.assessTool('payment_charge');
      expect(r.riskLevel).toBe('critical');
      expect(r.requiresApproval).toBe(true);
    });

    it('flags deploy_* as critical', () => {
      const r = guard.assessTool('deploy_staging');
      expect(r.riskLevel).toBe('critical');
      expect(r.requiresApproval).toBe(true);
    });

    it('flags send_email as medium but does not require approval', () => {
      const r = guard.assessTool('send_email');
      expect(r.riskLevel).toBe('medium');
      expect(r.requiresApproval).toBe(false);
    });

    it('flags write_file as medium but does not require approval', () => {
      const r = guard.assessTool('write_file');
      expect(r.riskLevel).toBe('medium');
      expect(r.requiresApproval).toBe(false);
    });

    it('passes through unknown safe tool', () => {
      const r = guard.assessTool('read_file');
      expect(r.safe).toBe(true);
      expect(r.riskLevel).toBe('low');
      expect(r.requiresApproval).toBe(false);
    });

    it('passes through get_weather', () => {
      const r = guard.assessTool('get_weather');
      expect(r.safe).toBe(true);
      expect(r.riskLevel).toBe('low');
    });

    it('matches exact pattern without glob', () => {
      const r = guard.assessTool('rm_rf');
      expect(r.requiresApproval).toBe(true);
    });

    it('flags eval_* as critical', () => {
      const r = guard.assessTool('eval_script');
      expect(r.riskLevel).toBe('critical');
      expect(r.requiresApproval).toBe(true);
    });
  });

  describe('getRiskLevel / requiresApproval', () => {
    const guard = new DangerousToolGuard();

    it('getRiskLevel returns correct level', () => {
      expect(guard.getRiskLevel('delete_all')).toBe('high');
      expect(guard.getRiskLevel('get_weather')).toBe('low');
      expect(guard.getRiskLevel('payment_go')).toBe('critical');
    });

    it('requiresApproval returns boolean', () => {
      expect(guard.requiresApproval('delete_all')).toBe(true);
      expect(guard.requiresApproval('read_file')).toBe(false);
    });
  });

  describe('rule management', () => {
    it('setRules replaces all rules', () => {
      const guard = new DangerousToolGuard();
      guard.setRules([{ pattern: 'my_custom_*', riskLevel: 'critical', requiresApproval: true, reason: 'custom' }]);
      expect(guard.getRules()).toHaveLength(1);
      expect(guard.assessTool('my_custom_thing').requiresApproval).toBe(true);
      expect(guard.assessTool('delete_*').requiresApproval).toBe(false);
    });

    it('addRule appends a rule', () => {
      const guard = new DangerousToolGuard();
      const before = guard.getRules().length;
      guard.addRule({ pattern: 'special_*', riskLevel: 'high', requiresApproval: true, reason: 'special' });
      expect(guard.getRules()).toHaveLength(before + 1);
      expect(guard.assessTool('special_op').requiresApproval).toBe(true);
    });
  });

  describe('approval flow', () => {
    const guard = new DangerousToolGuard({ approvalTimeoutMs: 60000 });

    it('requestApproval creates a pending request', () => {
      const req = guard.requestApproval('agent-1', 'delete_order', { orderId: '123' });
      expect(req.id).toBeTruthy();
      expect(req.toolName).toBe('delete_order');
      expect(req.agentId).toBe('agent-1');
      expect(req.riskLevel).toBe('high');
      expect(req.status).toBe('pending');
      expect(req.args).toEqual({ orderId: '123' });
      expect(req.requestedAt).toBeTruthy();
      expect(req.expiresAt).toBeTruthy();
    });

    it('approve sets status to approved', () => {
      const guard = new DangerousToolGuard();
      const req = guard.requestApproval('agent-1', 'delete_order', { orderId: '123' });
      const ok = guard.approve(req.id, 'admin-user');
      expect(ok).toBe(true);

      const status = guard.getApprovalStatus(req.id);
      expect(status!.status).toBe('approved');
      expect(status!.decidedBy).toBe('admin-user');
      expect(status!.decidedAt).toBeTruthy();
    });

    it('reject sets status to rejected', () => {
      const guard = new DangerousToolGuard();
      const req = guard.requestApproval('agent-1', 'drop_users', {});
      const ok = guard.reject(req.id, 'admin-user');
      expect(ok).toBe(true);

      const status = guard.getApprovalStatus(req.id);
      expect(status!.status).toBe('rejected');
    });

    it('returns false for unknown request', () => {
      const guard = new DangerousToolGuard();
      expect(guard.approve('nonexistent')).toBe(false);
      expect(guard.reject('nonexistent')).toBe(false);
    });

    it('cannot approve already decided request', () => {
      const guard = new DangerousToolGuard();
      const req = guard.requestApproval('agent-1', 'delete_order', {});
      guard.approve(req.id);
      expect(guard.approve(req.id)).toBe(false);
      expect(guard.reject(req.id)).toBe(false);
    });
  });

  describe('timeout', () => {
    it('auto-rejects expired pending request when autoBlockOnTimeout is true', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: -1, autoBlockOnTimeout: true });
      const req = guard.requestApproval('agent-1', 'delete_order', {});
      expect(req.status).toBe('pending');

      const status = guard.getApprovalStatus(req.id);
      expect(status!.status).toBe('rejected');
      expect(status!.decidedBy).toBe('system');
    });

    it('clearExpired removes expired pending requests', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: -1, autoBlockOnTimeout: false });
      guard.requestApproval('agent-1', 'delete_order', {});
      const cleared = guard.clearExpired();
      expect(cleared).toBe(1);
      expect(guard.listPendingApprovals()).toHaveLength(0);
    });
  });

  describe('listPendingApprovals / listApprovalHistory', () => {
    it('listPendingApprovals returns only pending requests', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: 60000 });
      const req1 = guard.requestApproval('agent-1', 'delete_1', {});
      const req2 = guard.requestApproval('agent-2', 'delete_2', {});
      guard.approve(req1.id);
      const pending = guard.listPendingApprovals();
      expect(pending).toHaveLength(1);
      expect(pending[0].id).toBe(req2.id);
    });

    it('listApprovalHistory returns all requests', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: 60000 });
      guard.requestApproval('agent-1', 'delete_1', {});
      guard.requestApproval('agent-1', 'delete_2', {});
      expect(guard.listApprovalHistory()).toHaveLength(2);
    });
  });

  describe('health', () => {
    it('returns correct stats', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: 60000 });
      guard.requestApproval('agent-1', 'delete_order', {});
      guard.requestApproval('agent-1', 'drop_users', {});
      guard.requestApproval('agent-1', 'send_email', {});
      guard.approve(guard.listPendingApprovals()[0].id);

      const h = guard.health();
      expect(h.rules).toBeGreaterThanOrEqual(15);
      expect(h.totalRequests).toBe(3);
      expect(h.pendingApprovals).toBe(2);
    });
  });

  describe('edge cases', () => {
    it('handles tool names with special characters', () => {
      const guard = new DangerousToolGuard();
      expect(() => guard.assessTool('tool-with-dashes')).not.toThrow();
      expect(() => guard.assessTool('')).not.toThrow();
    });

    it('handles empty args in requestApproval', () => {
      const guard = new DangerousToolGuard();
      const req = guard.requestApproval('agent-1', 'delete_order', {});
      expect(req.args).toEqual({});
    });

    it('getApprovalStatus returns undefined for unknown request', () => {
      const guard = new DangerousToolGuard();
      expect(guard.getApprovalStatus('nope')).toBeUndefined();
    });

    it('approving already-timed-out request returns false', () => {
      const guard = new DangerousToolGuard({ approvalTimeoutMs: -1, autoBlockOnTimeout: false });
      const req = guard.requestApproval('agent-1', 'delete_order', {});
      guard.clearExpired();
      expect(guard.approve(req.id)).toBe(false);
    });
  });
});
