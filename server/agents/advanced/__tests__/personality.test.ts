import { describe, test, expect, beforeAll, afterAll } from 'bun:test';

describe('PersonalityTraits', () => {
  test('validates traits are numbers 0-1', async () => {
    const { PersonalityTraitsSchema } = await import('../personality');
    const valid = PersonalityTraitsSchema.parse({ formality: 0.5, creativity: 0.8, riskTolerance: 0.2, verbosity: 0.6 });
    expect(valid.formality).toBe(0.5);
    expect(valid.creativity).toBe(0.8);
    expect(valid.riskTolerance).toBe(0.2);
    expect(valid.verbosity).toBe(0.6);
  });

  test('rejects formality below 0', async () => {
    const { PersonalityTraitsSchema } = await import('../personality');
    expect(() => PersonalityTraitsSchema.parse({ formality: -0.1, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 }))
      .toThrow();
  });

  test('rejects formality above 1', async () => {
    const { PersonalityTraitsSchema } = await import('../personality');
    expect(() => PersonalityTraitsSchema.parse({ formality: 1.1, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 }))
      .toThrow();
  });

  test('rejects non-number trait', async () => {
    const { PersonalityTraitsSchema } = await import('../personality');
    expect(() => PersonalityTraitsSchema.parse({ formality: 'high', creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 }))
      .toThrow();
  });

  test('accepts boundary values 0 and 1', async () => {
    const { PersonalityTraitsSchema } = await import('../personality');
    const t = PersonalityTraitsSchema.parse({ formality: 0, creativity: 1, riskTolerance: 0, verbosity: 1 });
    expect(t.formality).toBe(0);
    expect(t.creativity).toBe(1);
  });
});

describe('PersonalityProfile', () => {
  test('creates a valid personality profile schema', async () => {
    const { PersonalityProfileSchema } = await import('../personality');
    const profile = PersonalityProfileSchema.parse({
      id: 'the-analyst',
      name: 'The Analyst',
      description: 'Data-driven, cautious, and concise',
      traits: { formality: 0.8, creativity: 0.2, riskTolerance: 0.1, verbosity: 0.3 },
      tags: ['analytical', 'executive'],
    });
    expect(profile.id).toBe('the-analyst');
    expect(profile.traits.formality).toBe(0.8);
  });

  test('requires id, name, and traits', async () => {
    const { PersonalityProfileSchema } = await import('../personality');
    expect(() => PersonalityProfileSchema.parse({ name: 'No ID' })).toThrow();
    expect(() => PersonalityProfileSchema.parse({ id: 'no-name', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } })).toThrow();
  });

  test('auto-generates timestamps', async () => {
    const { PersonalityProfileSchema } = await import('../personality');
    const profile = PersonalityProfileSchema.parse({
      id: 'test-auto',
      name: 'Auto Timestamps',
      traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 },
    });
    expect(profile.createdAt).toBeDefined();
    expect(profile.updatedAt).toBeDefined();
    expect(profile.createdAt).toBe(profile.updatedAt);
  });
});

describe('PersonalityEngine', () => {
  test('createProfile stores and returns a profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    const profile = engine.createProfile({
      id: 'the-marketer',
      name: 'The Marketer',
      description: 'Creative and enthusiastic',
      traits: { formality: 0.3, creativity: 0.9, riskTolerance: 0.7, verbosity: 0.8 },
      tags: ['marketing', 'creative'],
    });
    expect(profile.id).toBe('the-marketer');
    expect(profile.name).toBe('The Marketer');
    expect(profile.createdAt).toBeDefined();
  });

  test('getProfile returns a profile by id', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'test-get', name: 'Get Test', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    const profile = engine.getProfile('test-get');
    expect(profile).toBeDefined();
    expect(profile!.id).toBe('test-get');
  });

  test('getProfile returns undefined for missing id', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(engine.getProfile('nonexistent')).toBeUndefined();
  });

  test('listProfiles returns all profiles', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'p1', name: 'P1', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine.createProfile({ id: 'p2', name: 'P2', traits: { formality: 0.6, creativity: 0.4, riskTolerance: 0.3, verbosity: 0.7 } });
    const profiles = engine.listProfiles();
    expect(profiles.length).toBe(2);
  });

  test('updateProfile modifies and returns updated profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'upd', name: 'Original', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    const updated = engine.updateProfile('upd', { name: 'Updated', traits: { formality: 0.9, creativity: 0.1, riskTolerance: 0.5, verbosity: 0.5 } });
    expect(updated.name).toBe('Updated');
    expect(updated.traits.formality).toBe(0.9);
    expect(updated.updatedAt).toBeDefined();
  });

  test('updateProfile throws for nonexistent profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(() => engine.updateProfile('ghost', { name: 'Ghost' })).toThrow('not found');
  });

  test('deleteProfile removes a profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'del', name: 'Delete Me', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    const result = engine.deleteProfile('del');
    expect(result).toBe(true);
    expect(engine.getProfile('del')).toBeUndefined();
  });

  test('deleteProfile returns false for missing profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(engine.deleteProfile('nonexistent')).toBe(false);
  });

  test('assign and get profile for an agent', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'ceo-profile', name: 'CEO Style', traits: { formality: 0.9, creativity: 0.3, riskTolerance: 0.6, verbosity: 0.4 } });
    engine.assignProfile('ceo-ai', 'ceo-profile');
    const agentProfile = engine.getAgentProfile('ceo-ai');
    expect(agentProfile).toBeDefined();
    expect(agentProfile!.id).toBe('ceo-profile');
  });

  test('getAgentProfile returns undefined for unassigned agent', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(engine.getAgentProfile('unassigned-agent')).toBeUndefined();
  });

  test('unassignProfile removes agent assignment', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'prof', name: 'Profile', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine.assignProfile('agent-1', 'prof');
    engine.unassignProfile('agent-1');
    expect(engine.getAgentProfile('agent-1')).toBeUndefined();
  });

  test('listAssignments returns all agent-profile pairs', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'prof-a', name: 'A', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine.assignProfile('agent-a', 'prof-a');
    engine.assignProfile('agent-b', 'prof-a');
    const assignments = engine.listAssignments();
    expect(assignments.length).toBe(2);
    expect(assignments.some(a => a.agentId === 'agent-a')).toBe(true);
    expect(assignments.some(a => a.agentId === 'agent-b')).toBe(true);
  });

  test('assignProfile throws for nonexistent profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(() => engine.assignProfile('agent-x', 'ghost-profile')).toThrow('not found');
  });

  test('getConfig returns default config', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    const config = engine.getConfig();
    expect(config.defaultFormality).toBeDefined();
    expect(config.enabled).toBe(true);
  });

  test('updateConfig modifies config', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.updateConfig({ enabled: false });
    expect(engine.getConfig().enabled).toBe(false);
  });

  test('getHealth returns status', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.profileCount).toBeDefined();
    expect(health.enabled).toBe(true);
  });

  test('getStats returns profile and assignment counts', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'stat-p', name: 'Stats', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine.assignProfile('stat-agent', 'stat-p');
    const stats = engine.getStats();
    expect(stats.totalProfiles).toBe(1);
    expect(stats.totalAssignments).toBe(1);
  });

  test('exportData returns serializable state', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'exp-p', name: 'Export', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine.assignProfile('exp-agent', 'exp-p');
    const data = engine.exportData();
    expect(data.profiles).toBeDefined();
    expect(data.assignments).toBeDefined();
    expect(data.config).toBeDefined();
    expect(data.profiles.length).toBe(1);
    expect(data.assignments.length).toBe(1);
  });

  test('importData restores state', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine1 = new PersonalityEngine();
    engine1.createProfile({ id: 'imp-p', name: 'Import', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } });
    engine1.assignProfile('imp-agent', 'imp-p');
    const data = engine1.exportData();

    const engine2 = new PersonalityEngine();
    engine2.importData(data);
    expect(engine2.getProfile('imp-p')).toBeDefined();
    expect(engine2.getAgentProfile('imp-agent')).toBeDefined();
  });
});

describe('AgentPersonality Routes', () => {
  const profilePayload = {
    id: 'route-test-profile',
    name: 'Route Test',
    description: 'Test profile for routes',
    traits: { formality: 0.8, creativity: 0.3, riskTolerance: 0.4, verbosity: 0.5 },
    tags: ['test'],
  };

  test('GET /health returns 200', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
  });

  test('GET /stats returns 200', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/stats');
    expect(res.status).toBe(200);
  });

  test('GET /profiles returns empty array initially', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  test('POST /profiles creates a profile', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profilePayload),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe('route-test-profile');
    expect(body.name).toBe('Route Test');
  });

  test('POST /profiles with no body returns 400', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles', { method: 'POST' });
    expect(res.status).toBe(400);
  });

  test('POST /profiles duplicate returns 409', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profilePayload),
    });
    expect(res.status).toBe(409);
  });

  test('GET /profiles/:id returns profile', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/route-test-profile');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe('route-test-profile');
  });

  test('GET /profiles/:id nonexistent returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/ghost');
    expect(res.status).toBe(404);
  });

  test('PUT /profiles/:id updates profile', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/route-test-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Updated Route' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.name).toBe('Updated Route');
  });

  test('PUT /profiles/:id nonexistent returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/ghost', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ghost' }),
    });
    expect(res.status).toBe(404);
  });

  test('DELETE /profiles/:id removes profile', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const profile2 = { id: 'delete-me', name: 'Delete Me', traits: { formality: 0.5, creativity: 0.5, riskTolerance: 0.5, verbosity: 0.5 } };
    await app.request('/profiles', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile2),
    });
    const res = await app.request('/profiles/delete-me', { method: 'DELETE' });
    expect(res.status).toBe(200);
    const getRes = await app.request('/profiles/delete-me');
    expect(getRes.status).toBe(404);
  });

  test('DELETE /profiles/:id nonexistent returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/ghost', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  test('POST /profiles/:id/render returns prompt influence', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/route-test-profile/render', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.prompt).toBeDefined();
    expect(body.prompt).toContain('Formal');
  });

  test('POST /profiles/:id/render nonexistent returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/profiles/ghost/render', { method: 'POST' });
    expect(res.status).toBe(404);
  });

  test('POST /assignments creates assignment', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'test-agent-1', profileId: 'route-test-profile' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.agentId).toBe('test-agent-1');
    expect(body.profileId).toBe('route-test-profile');
  });

  test('POST /assignments missing fields returns 400', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'incomplete' }),
    });
    expect(res.status).toBe(400);
  });

  test('POST /assignments nonexistent profile returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'agent-ghost', profileId: 'ghost-profile' }),
    });
    expect(res.status).toBe(404);
  });

  test('GET /assignments returns assignments', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.length).toBeGreaterThanOrEqual(1);
  });

  test('DELETE /assignments/:agentId unassigns', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments/test-agent-1', { method: 'DELETE' });
    expect(res.status).toBe(200);
  });

  test('DELETE /assignments/:agentId nonexistent returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/assignments/ghost-agent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  test('GET /agents/:agentId/profile returns assigned profile', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    await app.request('/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'profile-agent', profileId: 'route-test-profile' }),
    });
    const res = await app.request('/agents/profile-agent/profile');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe('route-test-profile');
  });

  test('GET /agents/:agentId/profile unassigned returns 404', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/agents/unassigned-agent/profile');
    expect(res.status).toBe(404);
  });

  test('GET /agents/:agentId/prompt returns rendered prompt', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/agents/prompt-agent/prompt?basePrompt=You+are+a+test+agent');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.prompt).toBeDefined();
  });

  test('GET /config returns config', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/config');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.maxProfiles).toBeGreaterThan(0);
  });

  test('PUT /config updates config', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.enabled).toBe(false);
    // Reset
    await app.request('/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
  });

  test('GET /export returns data', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/export');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profiles).toBeDefined();
    expect(body.assignments).toBeDefined();
  });

  test('POST /import with valid data restores state', async () => {
    const app = (await import('../../../routes/agent-personality')).default;
    const res = await app.request('/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profiles: [] }),
    });
    expect(res.status).toBe(200);
  });
});

describe('buildPromptInfluence', () => {
  test('generates formal prompt influence', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'formal-test', name: 'Formal', traits: { formality: 0.9, creativity: 0.3, riskTolerance: 0.2, verbosity: 0.4 } });
    const prompt = engine.buildPromptInfluence('formal-test');
    expect(prompt).toContain('Formal');
    expect(prompt).toContain('professional language');
  });

  test('generates creative prompt influence', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'creative-test', name: 'Creative', traits: { formality: 0.2, creativity: 0.9, riskTolerance: 0.7, verbosity: 0.8 } });
    const prompt = engine.buildPromptInfluence('creative-test');
    expect(prompt).toContain('Creative');
    expect(prompt).toContain('exploratory');
  });

  test('throws for nonexistent profile', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    expect(() => engine.buildPromptInfluence('ghost')).toThrow('not found');
  });

  test('renderAgentPrompt combines base prompt + personality', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    engine.createProfile({ id: 'ceo-style', name: 'CEO', traits: { formality: 0.9, creativity: 0.3, riskTolerance: 0.6, verbosity: 0.4 } });
    engine.assignProfile('ceo-ai', 'ceo-style');
    const result = engine.renderAgentPrompt('ceo-ai', 'You are the CEO AI assistant.');
    expect(result).toContain('You are the CEO AI assistant.');
    expect(result).toContain('Personality');
  });

  test('renderAgentPrompt returns base prompt when no profile assigned', async () => {
    const { PersonalityEngine } = await import('../personality');
    const engine = new PersonalityEngine();
    const result = engine.renderAgentPrompt('unassigned', 'Base prompt only');
    expect(result).toBe('Base prompt only');
  });
});
