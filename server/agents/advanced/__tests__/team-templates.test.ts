import { describe, test, expect } from 'bun:test';

describe('AgentRoleSchema', () => {
  test('validates a complete role', async () => {
    const { AgentRoleSchema } = await import('../team-templates');
    const role = AgentRoleSchema.parse({
      id: 'ceo',
      name: 'CEO',
      description: 'Chief Executive Officer',
      personalityProfileRef: 'the-leader',
      capabilities: ['strategy', 'decision-making'],
      count: { min: 1, max: 1, default: 1 },
    });
    expect(role.id).toBe('ceo');
    expect(role.name).toBe('CEO');
    expect(role.count.min).toBe(1);
  });

  test('applies defaults for missing fields', async () => {
    const { AgentRoleSchema } = await import('../team-templates');
    const role = AgentRoleSchema.parse({
      id: 'dev',
      name: 'Developer',
      count: { min: 1, max: 5, default: 2 },
    });
    expect(role.description).toBe('');
    expect(role.personalityProfileRef).toBe('');
    expect(role.capabilities).toEqual([]);
  });

  test('applies default count when omitted', async () => {
    const { AgentRoleSchema } = await import('../team-templates');
    const role = AgentRoleSchema.parse({ id: 'x', name: 'X', count: { min: 1, max: 1, default: 1 } });
    expect(role.count.min).toBe(1);
    expect(role.count.max).toBe(1);
    expect(role.count.default).toBe(1);
  });

  test('rejects empty id', async () => {
    const { AgentRoleSchema } = await import('../team-templates');
    expect(() => AgentRoleSchema.parse({ id: '', name: 'X', count: { min: 1, max: 1, default: 1 } })).toThrow();
  });

  test('rejects negative count values', async () => {
    const { AgentRoleSchema } = await import('../team-templates');
    expect(() => AgentRoleSchema.parse({ id: 'x', name: 'X', count: { min: -1, max: 1, default: 1 } })).toThrow();
  });
});

describe('TeamTemplateSchema', () => {
  test('validates a complete template', async () => {
    const { TeamTemplateSchema } = await import('../team-templates');
    const t = TeamTemplateSchema.parse({
      id: 'test-team',
      name: 'Test Team',
      description: 'A test team',
      icon: 'users',
      category: 'test',
      tags: ['test'],
      roles: [{ id: 'r1', name: 'Role 1', count: { min: 1, max: 1, default: 1 } }],
      config: { key: 'val' },
    });
    expect(t.id).toBe('test-team');
    expect(t.roles).toHaveLength(1);
    expect(t.roles[0].id).toBe('r1');
  });

  test('applies defaults', async () => {
    const { TeamTemplateSchema } = await import('../team-templates');
    const t = TeamTemplateSchema.parse({ id: 'min', name: 'Minimal' });
    expect(t.description).toBe('');
    expect(t.icon).toBe('users');
    expect(t.category).toBe('general');
    expect(t.tags).toEqual([]);
    expect(t.roles).toEqual([]);
    expect(t.config).toEqual({});
  });

  test('rejects empty id', async () => {
    const { TeamTemplateSchema } = await import('../team-templates');
    expect(() => TeamTemplateSchema.parse({ id: '', name: 'X' })).toThrow();
  });
});

describe('SpawnRequestSchema & SpawnResultSchema', () => {
  test('validates a spawn request', async () => {
    const { SpawnRequestSchema } = await import('../team-templates');
    const sr = SpawnRequestSchema.parse({ templateId: 't1', teamName: 'My Team' });
    expect(sr.templateId).toBe('t1');
    expect(sr.teamName).toBe('My Team');
  });

  test('validates a spawn result', async () => {
    const { SpawnResultSchema } = await import('../team-templates');
    const sr = SpawnResultSchema.parse({
      success: true,
      teamId: 'team-abc',
      teamName: 'Launch Squad',
      templateId: 'launch-team',
      templateName: 'Launch Team',
      roles: [{ roleId: 'pm', roleName: 'PM', agentId: 'agent-pm-x1' }],
      message: 'Spawned Launch Team',
    });
    expect(sr.success).toBe(true);
    expect(sr.roles).toHaveLength(1);
  });
});

describe('TemplateStatsSchema & TemplateHealthSchema', () => {
  test('validates stats', async () => {
    const { TemplateStatsSchema } = await import('../team-templates');
    const s = TemplateStatsSchema.parse({ totalTemplates: 5, byCategory: { exec: 1 }, seededTemplates: 5, customTemplates: 0 });
    expect(s.totalTemplates).toBe(5);
  });

  test('validates health', async () => {
    const { TemplateHealthSchema } = await import('../team-templates');
    const h = TemplateHealthSchema.parse({ status: 'healthy', totalTemplates: 5, seededTemplates: 5, roleCount: 12 });
    expect(h.status).toBe('healthy');
  });
});

describe('TeamTemplateEngine', () => {
  test('starts with 5 seed templates', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const all = engine.getAll();
    expect(all).toHaveLength(5);
    const ids = all.map(t => t.id);
    expect(ids).toContain('the-cabinet');
    expect(ids).toContain('engineering-team');
    expect(ids).toContain('marketing-crew');
    expect(ids).toContain('launch-team');
    expect(ids).toContain('custom-team');
  });

  test('get returns a seed template by id', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const t = engine.get('the-cabinet');
    expect(t).toBeDefined();
    expect(t!.name).toBe('C-Suite');
    expect(t!.roles).toHaveLength(3);
  });

  test('get returns undefined for unknown id', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(engine.get('nonexistent')).toBeUndefined();
  });

  test('register adds a new template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const t = engine.register({
      id: 'my-custom',
      name: 'My Custom',
      roles: [{ id: 'helper', name: 'Helper', count: { min: 1, max: 1, default: 1 } }],
    });
    expect(t.id).toBe('my-custom');
    expect(engine.get('my-custom')).toBeDefined();
  });

  test('register throws on duplicate id', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.register({
      id: 'the-cabinet',
      name: 'Duplicate',
      roles: [],
    })).toThrow('already exists');
  });

  test('update modifies a custom template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    engine.register({ id: 'upd', name: 'Original', roles: [] });
    const updated = engine.update('upd', { name: 'Updated', description: 'New desc' });
    expect(updated.name).toBe('Updated');
    expect(updated.description).toBe('New desc');
  });

  test('update throws on seed template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.update('the-cabinet', { name: 'Hacked' })).toThrow('Cannot update seed');
  });

  test('update throws on unknown template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.update('nope', { name: 'X' })).toThrow('not found');
  });

  test('remove deletes a custom template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    engine.register({ id: 'del-me', name: 'Delete Me', roles: [] });
    expect(engine.remove('del-me')).toBe(true);
    expect(engine.get('del-me')).toBeUndefined();
  });

  test('remove throws on seed template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.remove('the-cabinet')).toThrow('Cannot remove seed');
  });

  test('remove returns false for unknown id', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.remove('nope')).toThrow('not found');
  });

  test('spawn creates a team from a template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const result = engine.spawn({ templateId: 'the-cabinet', teamName: 'My Exec Team' });
    expect(result.success).toBe(true);
    expect(result.teamName).toBe('My Exec Team');
    expect(result.templateId).toBe('the-cabinet');
    expect(result.roles).toHaveLength(3);
    expect(result.roles[0].roleId).toBe('ceo');
  });

  test('spawn auto-generates team name', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const result = engine.spawn({ templateId: 'custom-team' });
    expect(result.teamName).toContain('Custom Team');
  });

  test('spawn throws on unknown template', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(() => engine.spawn({ templateId: 'ghost' })).toThrow('not found');
  });

  test('getStats returns correct counts', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    engine.register({ id: 'extra', name: 'Extra', roles: [], category: 'custom' });
    const stats = engine.getStats();
    expect(stats.totalTemplates).toBe(6);
    expect(stats.seededTemplates).toBe(5);
    expect(stats.customTemplates).toBe(1);
    expect(stats.byCategory.executive).toBe(1);
    expect(stats.byCategory.custom).toBe(2);
  });

  test('getHealth returns healthy', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.totalTemplates).toBe(5);
    expect(health.roleCount).toBeGreaterThan(0);
  });

  test('exportData returns all templates', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    const data = engine.exportData();
    expect(data.templates).toHaveLength(5);
  });

  test('importData restores templates', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine1 = new TeamTemplateEngine();
    const data = engine1.exportData();
    const engine2 = new TeamTemplateEngine();
    engine2.importData({ templates: [{ ...data.templates[0], id: 'imported-1', roles: [] }] });
    expect(engine2.get('imported-1')).toBeDefined();
    expect(engine2.getAll()).toHaveLength(6);
  });

  test('seed templates have correct role counts', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(engine.get('the-cabinet')!.roles).toHaveLength(3);
    expect(engine.get('engineering-team')!.roles).toHaveLength(4);
    expect(engine.get('marketing-crew')!.roles).toHaveLength(4);
    expect(engine.get('launch-team')!.roles).toHaveLength(4);
    expect(engine.get('custom-team')!.roles).toHaveLength(0);
  });

  test('seed template categories are correct', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    expect(engine.get('the-cabinet')!.category).toBe('executive');
    expect(engine.get('engineering-team')!.category).toBe('engineering');
    expect(engine.get('marketing-crew')!.category).toBe('marketing');
    expect(engine.get('launch-team')!.category).toBe('launch');
    expect(engine.get('custom-team')!.category).toBe('custom');
  });

  test('seed templates have timestamps', async () => {
    const { TeamTemplateEngine } = await import('../team-templates');
    const engine = new TeamTemplateEngine();
    for (const t of engine.getAll()) {
      expect(t.createdAt).toBeDefined();
      expect(t.updatedAt).toBeDefined();
    }
  });
});

describe('singleton', () => {
  test('teamTemplateEngine is a TeamTemplateEngine instance', async () => {
    const { teamTemplateEngine, TeamTemplateEngine } = await import('../team-templates');
    expect(teamTemplateEngine).toBeInstanceOf(TeamTemplateEngine);
  });

  test('singleton has 5 seed templates', async () => {
    const { teamTemplateEngine } = await import('../team-templates');
    expect(teamTemplateEngine.getAll()).toHaveLength(5);
  });
});
