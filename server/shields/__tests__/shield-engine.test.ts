import { describe, it, expect, beforeEach } from 'bun:test';
import { ShieldEngine } from '../shield-engine';
import { SealState } from '../shield-types';

describe('ShieldEngine', () => {
  const mockSnapshots = [
    { moduleName: 'permissions_config', data: { allowedTools: ['read', 'write'], blockedTools: [] } },
    { moduleName: 'credential_manager', data: { poolCount: 2, activeCredentials: 5 } },
  ];

  beforeEach(() => {
    ShieldEngine.resetForTest();
  });

  it('is a singleton', () => {
    const a = ShieldEngine.getInstance();
    const b = ShieldEngine.getInstance();
    expect(a).toBe(b);
  });

  it('starts in unsealed state', () => {
    const engine = ShieldEngine.getInstance();
    expect(engine.isSealed()).toBe(false);
    expect(engine.getSealState().state).toBe(SealState.Unsealed);
    expect(engine.getSealState().token).toBeNull();
  });

  it('checkSeal is no-op when never sealed', () => {
    expect(() => ShieldEngine.getInstance().checkSeal()).not.toThrow();
  });

  it('seals and returns a ShieldToken', () => {
    const token = ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    expect(token.hash).toBeTruthy();
    expect(token.hash.length).toBeGreaterThan(20);
    expect(token.sealedBy).toBe('founder-1');
    expect(token.modules).toEqual(['credential_manager', 'permissions_config']);
    expect(token.timestamp).toBeGreaterThan(0);
  });

  it('isSealed returns true after sealing', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    expect(ShieldEngine.getInstance().isSealed()).toBe(true);
  });

  it('checkSeal throws after sealing', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    expect(() => ShieldEngine.getInstance().checkSeal()).toThrow(/SHIELD_ACTIVE/i);
  });

  it('verifySeal returns intact with matching snapshots', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    const result = ShieldEngine.getInstance().verifySeal(mockSnapshots);
    expect(result.intact).toBe(true);
    expect(result.state).toBe(SealState.Sealed);
  });

  it('verifySeal detects tampered snapshots', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    const tampered = [
      { moduleName: 'permissions_config', data: { allowedTools: ['*'], blockedTools: [] } },
      { moduleName: 'credential_manager', data: { poolCount: 2, activeCredentials: 5 } },
    ];
    const result = ShieldEngine.getInstance().verifySeal(tampered);
    expect(result.intact).toBe(false);
    expect(result.state).toBe(SealState.Broken);
  });

  it('verifySeal defaults to stored snapshots and returns intact', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    const result = ShieldEngine.getInstance().verifySeal();
    expect(result.intact).toBe(true);
  });

  it('unseal clears sealed state', () => {
    const engine = ShieldEngine.getInstance();
    engine.seal(mockSnapshots, 'founder-1');
    expect(engine.isSealed()).toBe(true);
    engine.unseal('founder-1');
    expect(engine.isSealed()).toBe(false);
    expect(engine.getSealState().state).toBe(SealState.Unsealed);
  });

  it('checkSeal works after unseal', () => {
    const engine = ShieldEngine.getInstance();
    engine.seal(mockSnapshots, 'founder-1');
    engine.unseal('founder-1');
    expect(() => engine.checkSeal()).not.toThrow();
  });

  it('resetForTest clears all state', () => {
    const engine = ShieldEngine.getInstance();
    engine.seal(mockSnapshots, 'founder-1');
    expect(engine.isSealed()).toBe(true);
    ShieldEngine.resetForTest();
    const fresh = ShieldEngine.getInstance();
    expect(fresh.isSealed()).toBe(false);
  });

  it('computeHash is deterministic', () => {
    const engine = ShieldEngine.getInstance();
    const hash1 = engine.computeHash(mockSnapshots);
    const hash2 = engine.computeHash(mockSnapshots);
    expect(hash1).toBe(hash2);
  });

  it('computeHash differs for different data', () => {
    const engine = ShieldEngine.getInstance();
    const different = [
      { moduleName: 'permissions_config', data: { allowedTools: ['read'] } },
      { moduleName: 'credential_manager', data: { poolCount: 99 } },
    ];
    expect(engine.computeHash(mockSnapshots)).not.toBe(engine.computeHash(different));
  });

  it('state transitions to broken when snapshots diverge from sealed hash', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    const mutated = [
      { moduleName: 'permissions_config', data: { allowedTools: ['read', 'write', 'delete'], blockedTools: [] } },
      { moduleName: 'credential_manager', data: { poolCount: 2, activeCredentials: 5 } },
    ];
    const result = ShieldEngine.getInstance().verifySeal(mutated);
    expect(result.intact).toBe(false);
    expect(result.state).toBe(SealState.Broken);
  });

  it('broken seal is persisted in state', () => {
    ShieldEngine.getInstance().seal(mockSnapshots, 'founder-1');
    const mutated = [
      { moduleName: 'permissions_config', data: { allowedTools: ['*'] } },
      { moduleName: 'credential_manager', data: { poolCount: 2, activeCredentials: 5 } },
    ];
    ShieldEngine.getInstance().verifySeal(mutated);
    expect(ShieldEngine.getInstance().getSealState().state).toBe(SealState.Broken);
  });
});
