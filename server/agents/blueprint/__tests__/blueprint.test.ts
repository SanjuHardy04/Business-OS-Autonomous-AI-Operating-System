import { describe, it, expect } from 'bun:test';
import {
  BlueprintSystem,
  BlueprintStateError,
  canBlueprintTransition,
  BlueprintLifecycleSchema,
} from '../index';

describe('Blueprint System', () => {
  it('parses lifecycle enum', () => {
    expect(BlueprintLifecycleSchema.parse('onboard')).toBe('onboard');
    expect(() => BlueprintLifecycleSchema.parse('explode')).toThrow();
  });

  it('allows valid transition onboard -> deploy', () => {
    expect(canBlueprintTransition('onboard', 'deploy')).toBe(true);
  });

  it('rejects invalid transition onboard -> snapshot', () => {
    expect(canBlueprintTransition('onboard', 'snapshot')).toBe(false);
  });

  it('transitions an agent through lifecycle', () => {
    const sys = new BlueprintSystem();
    sys.transition('ceo-ai', 'deploy');
    expect(sys.getState('ceo-ai')).toBe('deploy');
    sys.transition('ceo-ai', 'snapshot');
    expect(sys.getState('ceo-ai')).toBe('snapshot');
  });

  it('throws on invalid transition', () => {
    const sys = new BlueprintSystem();
    expect(() => sys.transition('a', 'snapshot')).toThrow(BlueprintStateError);
  });

  it('defaults new agent to onboard then transitions', () => {
    const sys = new BlueprintSystem();
    expect(sys.getState('x')).toBeUndefined();
    sys.transition('x', 'deploy');
    expect(sys.getState('x')).toBe('deploy');
  });

  it('snapshots and restores full state', () => {
    const sys = new BlueprintSystem();
    sys.transition('a', 'deploy');
    const snap = sys.snapshot('a', { model: 'opus', tier: 'head' }, [{ note: 'hi' }], ['key1']);
    expect(snap.agentId).toBe('a');
    expect(snap.config).toEqual({ model: 'opus', tier: 'head' });
    expect(snap.memory).toHaveLength(1);
    expect(sys.hasSnapshot('a')).toBe(true);
    const restored = sys.restore('a');
    expect(restored.config).toEqual({ model: 'opus', tier: 'head' });
    expect(sys.getState('a')).toBe('restore');
  });

  it('throws when restoring missing snapshot', () => {
    const sys = new BlueprintSystem();
    expect(() => sys.restore('missing')).toThrow(/No snapshot/);
  });

  it('respects snapshots-disabled flag', () => {
    const sys = new BlueprintSystem();
    sys.setSnapshotsEnabled(false);
    expect(() => sys.snapshot('a', {})).toThrow(/disabled/);
  });

  it('migrate transitions from deploy', () => {
    const sys = new BlueprintSystem();
    sys.transition('a', 'deploy');
    sys.transition('a', 'migrate');
    expect(sys.getState('a')).toBe('migrate');
  });

  it('uninstall removes snapshot and resets lifecycle', () => {
    const sys = new BlueprintSystem();
    sys.transition('a', 'deploy');
    sys.snapshot('a', { x: 1 });
    sys.uninstall('a');
    expect(sys.getState('a')).toBe('uninstall');
    expect(sys.hasSnapshot('a')).toBe(false);
  });

  it('uninstall from onboard is allowed', () => {
    const sys = new BlueprintSystem();
    sys.uninstall('a');
    expect(sys.getState('a')).toBe('uninstall');
  });

  it('lists all agent lifecycles', () => {
    const sys = new BlueprintSystem();
    sys.transition('a', 'deploy');
    sys.transition('b', 'deploy');
    const list = sys.list();
    expect(list).toHaveLength(2);
    expect(list.map(l => l.agentId).sort()).toEqual(['a', 'b']);
  });

  it('resets all state', () => {
    const sys = new BlueprintSystem();
    sys.transition('a', 'deploy');
    sys.snapshot('a', {});
    sys.reset();
    expect(sys.getState('a')).toBeUndefined();
    expect(sys.hasSnapshot('a')).toBe(false);
  });
});
