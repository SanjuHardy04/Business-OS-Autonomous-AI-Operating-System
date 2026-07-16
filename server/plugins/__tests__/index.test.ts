import { describe, it, expect, beforeEach } from 'bun:test';
import { PluginSystem, PluginError } from '../index';
import { validateManifest } from '../sdk';
import type { PluginModule, PluginContext } from '../sdk';

const ctx: PluginContext = { config: {}, logger: () => {} };

function mod(overrides: Record<string, unknown> = {}, extra: Partial<PluginModule> = {}): PluginModule {
  return {
    manifest: validateManifest({ id: 'p1', name: 'P1', version: '1.0.0', type: 'tool', ...overrides }),
    ...extra,
  };
}

describe('PluginSystem', () => {
  let sys: PluginSystem;
  beforeEach(() => {
    sys = new PluginSystem();
  });

  it('registers and lists a plugin', () => {
    const entry = sys.register(mod());
    expect(entry.status).toBe('loaded');
    expect(sys.size).toBe(1);
    expect(sys.isLoaded('p1')).toBe(true);
    expect(sys.get('p1')?.manifest.name).toBe('P1');
  });

  it('calls onLoad when enabled', () => {
    let loaded = false;
    sys.register(mod({}, { onLoad: () => { loaded = true; } }));
    expect(loaded).toBe(true);
  });

  it('skips onLoad when disabled', () => {
    let loaded = false;
    sys.register(mod({ enabled: false }, { onLoad: () => { loaded = true; } }));
    expect(loaded).toBe(false);
  });

  it('rejects duplicate registration', () => {
    sys.register(mod());
    expect(() => sys.register(mod())).toThrow(PluginError);
    expect(() => sys.register(mod())).toThrow(/ALREADY_LOADED/);
  });

  it('rejects missing dependency', () => {
    expect(() => sys.register(mod({ id: 'p2', dependencies: ['missing'] }))).toThrow(/DEP_MISSING/);
  });

  it('allows missing dependency when disabled', () => {
    const sys2 = new PluginSystem({ failOnMissingDependency: false });
    const entry = sys2.register(mod({ id: 'p2', dependencies: ['missing'] }));
    expect(entry.status).toBe('loaded');
  });

  it('loads dependency-ordered plugins successfully', () => {
    sys.register(mod({ id: 'base' }));
    const entry = sys.register(mod({ id: 'ext', dependencies: ['base'] }));
    expect(entry.status).toBe('loaded');
  });

  it('unregisters and calls onUnload', () => {
    let unloaded = false;
    sys.register(mod({}, { onUnload: () => { unloaded = true; } }));
    sys.unregister('p1');
    expect(unloaded).toBe(true);
    expect(sys.isLoaded('p1')).toBe(false);
  });

  it('throws on unregister of unknown plugin', () => {
    expect(() => sys.unregister('nope')).toThrow(/NOT_FOUND/);
  });

  it('filters by type', () => {
    sys.register(mod({ id: 't1', type: 'tool' }));
    sys.register(mod({ id: 'pr1', type: 'provider' }));
    expect(sys.getByType('tool')).toHaveLength(1);
    expect(sys.getByType('provider')).toHaveLength(1);
  });

  it('invokes onConfigChange with merged config', () => {
    let seen: Record<string, unknown> = {};
    sys.register(mod({}, { onConfigChange: (_c, cfg) => { seen = cfg; } }));
    sys.configure('p1', { apiKey: 'x' }, ctx);
    expect(seen).toEqual({ apiKey: 'x' });
  });

  it('captures onLoad async errors as status error', async () => {
    sys.register(mod({}, { onLoad: async () => { throw new Error('boom'); } }));
    await new Promise(r => setTimeout(r, 10));
    expect(sys.get('p1')?.status).toBe('error');
    expect(sys.get('p1')?.error).toBe('boom');
  });

  it('enforces max plugins limit', () => {
    const small = new PluginSystem({ maxPlugins: 1 });
    small.register(mod({ id: 'one' }));
    expect(() => small.register(mod({ id: 'two' }))).toThrow(/LOAD_FAILED/);
  });

  it('reports health with type breakdown and error count', () => {
    sys.register(mod({ id: 'a', type: 'tool' }));
    sys.register(mod({ id: 'b', type: 'tool' }));
    const h = sys.health();
    expect(h.ok).toBe(true);
    expect(h.count).toBe(2);
    expect(h.byType.tool).toBe(2);
    expect(h.errors).toBe(0);
  });

  it('clears all plugins', () => {
    sys.register(mod());
    sys.clear();
    expect(sys.size).toBe(0);
  });
});
