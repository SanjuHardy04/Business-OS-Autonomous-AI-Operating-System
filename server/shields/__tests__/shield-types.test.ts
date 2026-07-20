import { describe, it, expect } from 'bun:test';
import {
  SealState,
  SHIELD_POINTS,
  type ShieldPoint,
  type ShieldToken,
  type ShieldError,
  type ModuleSnapshot,
} from '../shield-types';

describe('SealState', () => {
  it('has three states: sealed, unsealed, broken', () => {
    expect(SealState.Sealed).toBe('sealed');
    expect(SealState.Unsealed).toBe('unsealed');
    expect(SealState.Broken).toBe('broken');
  });
});

describe('SHIELD_POINTS', () => {
  it('defines 10 shield points', () => {
    expect(SHIELD_POINTS.length).toBe(10);
  });

  it('defines permissions config shield point', () => {
    const perms = SHIELD_POINTS.find(p => p.name === 'permissions_config');
    expect(perms).toBeDefined();
    expect(perms!.file).toContain('permissions.ts');
    expect(perms!.mutationPoints.length).toBeGreaterThanOrEqual(5);
  });

  it('defines credential manager shield point', () => {
    const creds = SHIELD_POINTS.find(p => p.name === 'credential_manager');
    expect(creds).toBeDefined();
    expect(creds!.mutationPoints).toContain('addCredential');
    expect(creds!.mutationPoints).toContain('removeCredential');
    expect(creds!.mutationPoints).not.toContain('getCredential');
  });

  it('defines agent config store shield point with shielded fields', () => {
    const config = SHIELD_POINTS.find(p => p.name === 'agent_config_store');
    expect(config).toBeDefined();
    expect(config!.shieldedFields).toEqual(['autonomyLevel', 'systemPrompt', 'apiKey', 'toolNames']);
  });

  it('defines all expected shield points by name', () => {
    const names = SHIELD_POINTS.map(p => p.name).sort();
    expect(names).toEqual([
      'agent_config_store',
      'audit_trail',
      'bridge',
      'credential_manager',
      'dangerous_tool_guard',
      'governance_audit',
      'permission_manager',
      'permissions_config',
      'sandbox_config',
      'tool_access',
    ].sort());
  });

  it('every shield point has a unique name', () => {
    const names = SHIELD_POINTS.map(p => p.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('ShieldToken interface', () => {
  it('matches the expected shape when constructed', () => {
    const token: ShieldToken = {
      hash: 'abc123',
      timestamp: Date.now(),
      sealedBy: 'founder-1',
      modules: ['permissions_config', 'credential_manager'],
    };
    expect(token.hash).toBe('abc123');
    expect(token.sealedBy).toBe('founder-1');
    expect(token.modules.length).toBe(2);
  });
});

describe('ModuleSnapshot interface', () => {
  it('holds module name and snapshot data', () => {
    const snapshot: ModuleSnapshot = {
      moduleName: 'permissions_config',
      data: { key: 'value' },
    };
    expect(snapshot.moduleName).toBe('permissions_config');
    expect(snapshot.data).toEqual({ key: 'value' });
  });
});

describe('ShieldError', () => {
  it('is produced by shield violations', () => {
    const err: ShieldError = {
      code: 'SHIELD_ACTIVE',
      message: 'Cannot mutate while shield is sealed',
      module: 'permissions_config',
      timestamp: Date.now(),
    };
    expect(err.code).toBe('SHIELD_ACTIVE');
  });
});
