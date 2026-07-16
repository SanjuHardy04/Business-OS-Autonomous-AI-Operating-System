import { describe, it, expect, beforeEach } from 'bun:test';
import { AgentTemplateLibrary, seedDefaultTemplates, AgentTemplateSchema } from '../templates';

describe('Agent Template System', () => {
  let lib: AgentTemplateLibrary;
  beforeEach(() => {
    lib = new AgentTemplateLibrary();
  });

  it('registers and lists templates', () => {
    lib.register(AgentTemplateSchema.parse({ id: 'w', name: 'W', role: 'r', model: 'haiku', autonomyLevel: 1, tier: 'worker' }));
    expect(lib.list()).toHaveLength(1);
    expect(lib.has('w')).toBe(true);
  });

  it('instantiates a template into valid AgentConfig', () => {
    lib.register(AgentTemplateSchema.parse({ id: 'w', name: 'Worker', role: 'do', model: 'sonnet', autonomyLevel: 2, tier: 'worker', toolNames: ['file_ops'] }));
    const cfg = lib.instantiate('w', { id: 'my-worker' });
    expect(cfg.id).toBe('my-worker');
    expect(cfg.model).toBe('sonnet');
    expect(cfg.toolNames).toEqual(['file_ops']);
    expect(() => lib.instantiate('w', { id: 'my-worker' })).not.toThrow();
  });

  it('throws on unknown template', () => {
    expect(() => lib.instantiate('ghost')).toThrow(/NO_TEMPLATE/);
  });

  it('applies overrides', () => {
    lib.register(AgentTemplateSchema.parse({ id: 'w', name: 'Worker', role: 'do', model: 'sonnet', autonomyLevel: 2, tier: 'worker' }));
    const cfg = lib.instantiate('w', { id: 'x', name: 'Custom', model: 'opus', autonomyLevel: 3, toolNames: ['a', 'b'] });
    expect(cfg.name).toBe('Custom');
    expect(cfg.model).toBe('opus');
    expect(cfg.autonomyLevel).toBe(3);
    expect(cfg.toolNames).toEqual(['a', 'b']);
  });

  it('rejects invalid agent id in override', () => {
    lib.register(AgentTemplateSchema.parse({ id: 'w', name: 'W', role: 'r', model: 'haiku', autonomyLevel: 1, tier: 'worker' }));
    expect(() => lib.instantiate('w', { id: 'Bad_ID' })).toThrow(/BAD_ID/);
  });

  it('seeds default templates', () => {
    seedDefaultTemplates(lib);
    const ids = lib.list().map(t => t.id);
    expect(ids).toContain('ceo');
    expect(ids).toContain('cto');
    expect(ids).toContain('researcher');
    expect(lib.get('ceo')?.tier).toBe('orchestrator');
  });

  it('does not duplicate seed on repeated calls', () => {
    seedDefaultTemplates(lib);
    seedDefaultTemplates(lib);
    expect(lib.list().filter(t => t.id === 'ceo')).toHaveLength(1);
  });
});
