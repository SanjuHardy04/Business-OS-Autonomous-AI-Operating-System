import { describe, it, expect, beforeEach } from 'bun:test';
import { PluginRegistry } from '../registry';
import { PluginSystem } from '../../plugins/index';
import { PluginManifestSchema } from '../../plugins/sdk';

function manifest(id: string, deps: string[] = []) {
  return PluginManifestSchema.parse({
    id,
    name: id,
    version: '1.0.0',
    type: 'tool',
    entry: `./${id}.js`,
    dependencies: deps,
  });
}

describe('Plugin Registry & Marketplace', () => {
  let reg: PluginRegistry;
  beforeEach(() => {
    reg = new PluginRegistry(new PluginSystem());
  });

  it('publishes and lists available plugins', () => {
    reg.publish({ manifest: manifest('p1'), source: 'local' });
    expect(reg.available()).toHaveLength(1);
    expect(reg.search('p1')).toHaveLength(1);
  });

  it('installs a plugin from catalog', () => {
    reg.publish({ manifest: manifest('p1'), source: 'local' });
    const id = reg.install('p1');
    expect(id).toBe('p1');
    expect(reg.isInstalled('p1')).toBe(true);
    expect(reg.installed()).toEqual(['p1']);
  });

  it('throws when installing unknown plugin', () => {
    expect(() => reg.install('nope')).toThrow(/NOT_IN_CATALOG/);
  });

  it('detects dependency issues on install', () => {
    reg.publish({ manifest: manifest('p2', ['missing-dep']), source: 'local' });
    expect(() => reg.install('p2')).toThrow(/DEP_ISSUES/);
  });

  it('installs plugin with satisfied dependency', () => {
    reg.publish({ manifest: manifest('base'), source: 'local' });
    reg.install('base');
    reg.publish({ manifest: manifest('p3', ['base']), source: 'local' });
    expect(reg.install('p3')).toBe('p3');
  });

  it('uninstalls an installed plugin', () => {
    reg.publish({ manifest: manifest('p1'), source: 'local' });
    reg.install('p1');
    reg.uninstall('p1');
    expect(reg.isInstalled('p1')).toBe(false);
  });

  it('throws when uninstalling not-installed plugin', () => {
    expect(() => reg.uninstall('ghost')).toThrow(/NOT_INSTALLED/);
  });

  it('exposes manifest from either catalog or system', () => {
    reg.publish({ manifest: manifest('p1'), source: 'local' });
    expect(reg.manifestOf('p1')?.id).toBe('p1');
    reg.install('p1');
    expect(reg.manifestOf('p1')?.id).toBe('p1');
  });

  it('unpublishes catalog entry', () => {
    reg.publish({ manifest: manifest('p1'), source: 'local' });
    expect(reg.unpublish('p1')).toBe(true);
    expect(reg.available()).toHaveLength(0);
  });
});
