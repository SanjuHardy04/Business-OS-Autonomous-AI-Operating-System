import { describe, it, expect } from 'bun:test';
import {
  PluginManifestSchema,
  validateManifest,
  detectDependencyIssues,
  PluginError,
} from '../sdk';
import type { PluginModule } from '../sdk';

function makeModule(overrides: Partial<PluginModule['manifest']> = {}): PluginModule {
  return {
    manifest: {
      id: 'test-plugin',
      name: 'Test Plugin',
      version: '1.0.0',
      type: 'tool',
      ...overrides,
    },
  };
}

describe('Plugin SDK schemas', () => {
  it('validates a minimal valid manifest', () => {
    const m = validateManifest({ id: 'a-plugin', name: 'A', version: '1.0.0', type: 'provider' });
    expect(m.id).toBe('a-plugin');
    expect(m.enabled).toBe(true);
    expect(m.dependencies).toEqual([]);
  });

  it('rejects non-kebab-case id', () => {
    expect(() => PluginManifestSchema.parse({ id: 'Bad_ID', name: 'A', version: '1', type: 'tool' })).toThrow();
  });

  it('rejects unknown type', () => {
    expect(() => PluginManifestSchema.parse({ id: 'a', name: 'A', version: '1', type: 'exploit' })).toThrow();
  });

  it('applies defaults', () => {
    const m = PluginManifestSchema.parse({ id: 'a', name: 'A', version: '1', type: 'tool' });
    expect(m.description).toBe('');
    expect(m.author).toBe('unknown');
    expect(m.permissions).toEqual([]);
    expect(m.entrypoint).toBe('index.ts');
  });

  it('throws PluginError on invalid manifest', () => {
    expect(() => validateManifest({ id: 123, type: 'tool' })).toThrow(PluginError);
  });

  it('detects missing dependencies', () => {
    const manifest = validateManifest({ id: 'b', name: 'B', version: '1', type: 'tool', dependencies: ['a', 'c'] });
    const missing = detectDependencyIssues(manifest, new Set(['a']));
    expect(missing).toEqual(['c']);
  });

  it('finds no missing dependencies when all loaded', () => {
    const manifest = validateManifest({ id: 'b', name: 'B', version: '1', type: 'tool', dependencies: ['a'] });
    expect(detectDependencyIssues(manifest, new Set(['a']))).toEqual([]);
  });
});
