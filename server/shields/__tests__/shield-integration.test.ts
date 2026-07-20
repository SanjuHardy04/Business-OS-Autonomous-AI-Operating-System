import { describe, it, expect, beforeEach } from 'bun:test';
import { ShieldEngine } from '../shield-engine';
import { SealState } from '../shield-types';

// Import shielded modules to test actual runtime blocking
import * as permissions from '../../mcp/permissions';
import { setToolAccessConfig, getToolAccessConfig } from '../../agents/security/tool-access';
import { AuditTrail } from '../../agents/security/audit-trail';

function getEmptySnapshots() {
  return [
    { moduleName: 'permissions_config', data: {} },
    { moduleName: 'tool_access', data: {} },
    { moduleName: 'permission_manager', data: {} },
    { moduleName: 'credential_manager', data: {} },
    { moduleName: 'dangerous_tool_guard', data: {} },
    { moduleName: 'agent_config_store', data: {} },
    { moduleName: 'audit_trail', data: {} },
    { moduleName: 'governance_audit', data: {} },
    { moduleName: 'bridge', data: {} },
    { moduleName: 'sandbox_config', data: {} },
  ];
}

describe('S10 Shield Integration', () => {
  beforeEach(() => {
    ShieldEngine.resetForTest();
  });

  // ----- Unsealed: all mutations work -----

  it('allows mutations when not sealed', () => {
    expect(() => permissions.setPermissionsConfig({
      permissions: [],
      defaultMaxCallsPerMinute: 60,
      auditLogEnabled: false,
    })).not.toThrow();
  });

  it('allows permissions tool checks when not sealed', () => {
    expect(() => permissions.checkToolAllowed({
      serverId: 'test',
      toolName: 'ping',
      toolArgs: {},
    })).not.toThrow();
  });

  it('allows tool-access mutations when not sealed', () => {
    expect(() => setToolAccessConfig({
      policies: [],
      defaultMaxCallsPerMinute: 60,
      auditLogEnabled: false,
    })).not.toThrow();
  });

  it('allows audit trail clear/import when not sealed', () => {
    const trail = new AuditTrail(100);
    expect(() => trail.clear()).not.toThrow();
    expect(() => trail.importChain([])).not.toThrow();
  });

  // ----- Sealed: all mutations throw SHIELD_ACTIVE -----

  it('blocks permissions_config mutations when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.setPermissionsConfig({
      permissions: [],
      defaultMaxCallsPerMinute: 99,
      auditLogEnabled: true,
    })).toThrow('SHIELD_ACTIVE');
  });

  it('blocks setAgentPermission when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.setAgentPermission('agent-x', {
      allowedTools: ['ping'],
      blockedTools: [],
    })).toThrow('SHIELD_ACTIVE');
  });

  it('blocks removeAgentPermission when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.removeAgentPermission('no-such-agent')).toThrow('SHIELD_ACTIVE');
  });

  it('blocks clearAuditLog when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.clearAuditLog()).toThrow('SHIELD_ACTIVE');
  });

  it('blocks resetRateLimitWindows when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.resetRateLimitWindows()).toThrow('SHIELD_ACTIVE');
  });

  it('blocks tool-access config mutations when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => setToolAccessConfig({
      policies: [],
      defaultMaxCallsPerMinute: 999,
      auditLogEnabled: false,
    })).toThrow('SHIELD_ACTIVE');
  });

  it('blocks audit trail clear when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    const trail = new AuditTrail(100);
    expect(() => trail.clear()).toThrow('SHIELD_ACTIVE');
  });

  it('blocks audit trail importChain when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    const trail = new AuditTrail(100);
    expect(() => trail.importChain([])).toThrow('SHIELD_ACTIVE');
  });

  // ----- Reads still work when sealed -----

  it('allows read operations when sealed', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.checkToolAllowed({
      serverId: 'test',
      toolName: 'ping',
      toolArgs: {},
    })).not.toThrow();
    expect(() => permissions.getAuditLog()).not.toThrow();
    expect(() => getToolAccessConfig()).not.toThrow();
  });

  // ----- Unseal restores mutation capability -----

  it('restores mutation after unseal', () => {
    ShieldEngine.getInstance().seal(getEmptySnapshots(), 'test');
    expect(() => permissions.setPermissionsConfig({
      permissions: [],
      defaultMaxCallsPerMinute: 99,
      auditLogEnabled: true,
    })).toThrow('SHIELD_ACTIVE');

    ShieldEngine.getInstance().unseal('test');

    expect(() => permissions.setPermissionsConfig({
      permissions: [],
      defaultMaxCallsPerMinute: 60,
      auditLogEnabled: false,
    })).not.toThrow();
  });

  // ----- verifySeal works -----

  it('verifySeal returns intact when sealed with snapshots', () => {
    const snapshots = [
      { moduleName: 'permissions_config', data: { toolCount: 3 } },
      { moduleName: 'credential_manager', data: { poolCount: 2 } },
    ];
    ShieldEngine.getInstance().seal(snapshots, 'verifier');
    const result = ShieldEngine.getInstance().verifySeal(snapshots);
    expect(result.intact).toBe(true);
    expect(result.state).toBe(SealState.Sealed);
  });

  // ----- seal/unseal transitions through correct states -----

  it('transitions through unsealed -> sealed -> unsealed states', () => {
    const engine = ShieldEngine.getInstance();
    expect(engine.getSealState().state).toBe(SealState.Unsealed);

    engine.seal(getEmptySnapshots(), 'admin');
    expect(engine.getSealState().state).toBe(SealState.Sealed);
    expect(engine.getSealState().token).not.toBeNull();

    engine.unseal('admin');
    expect(engine.getSealState().state).toBe(SealState.Unsealed);
    expect(engine.getSealState().token).toBeNull();
  });
});
