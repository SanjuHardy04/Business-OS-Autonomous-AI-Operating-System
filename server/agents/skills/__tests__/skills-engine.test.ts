import { describe, it, expect, beforeEach } from 'bun:test';
import { SkillsEngine } from '../skills-engine';
import { SEED_SKILLS } from '../skills-seeds';
import { SkillInstallResultSchema } from '../skills-types';
import { agentConfigStore } from '../../agent-config-store';
import type { AgentConfig } from '../../agent-config-types';

const TEST_AGENT: AgentConfig = {
  id: 'test-agent',
  name: 'Test Agent',
  role: 'Testing purposes',
  model: 'claude-sonnet-4',
  autonomyLevel: 2,
  tier: 'worker',
  departmentId: 'engineering',
  dailyBudget: 50,
  icon: '🤖',
  accentColor: 'teal',
  systemPrompt: 'You are a test agent.',
  toolNames: ['search', 'calculate'],
  useSystemKey: true,
};

describe('Skill Seeds', () => {
  it('has exactly 7 seed skills', () => {
    expect(SEED_SKILLS).toHaveLength(7);
  });

  it('all seeds have unique ids', () => {
    const ids = SEED_SKILLS.map(s => s.manifest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all seeds have valid semver versions', () => {
    for (const seed of SEED_SKILLS) {
      expect(seed.manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('all seeds have valid kebab-case ids', () => {
    for (const seed of SEED_SKILLS) {
      expect(seed.manifest.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('all seeds have at least one tool', () => {
    for (const seed of SEED_SKILLS) {
      expect(seed.tools.length).toBeGreaterThan(0);
    }
  });
});

describe('SkillsEngine', () => {
  let engine: SkillsEngine;

  beforeEach(() => {
    agentConfigStore.reset();
    engine = new SkillsEngine();
  });

  describe('list', () => {
    it('returns all 7 seed skills', () => {
      const all = engine.list();
      expect(all).toHaveLength(7);
    });

    it('filters by category', () => {
      const devops = engine.list('devops');
      expect(devops).toHaveLength(1);
      expect(devops[0].manifest.id).toBe('monitoring');
    });

    it('returns empty for unknown category', () => {
      const result = engine.list('nonexistent');
      expect(result).toHaveLength(0);
    });
  });

  describe('get', () => {
    it('gets by id', () => {
      const skill = engine.get('report-writing');
      expect(skill).toBeDefined();
      expect(skill?.manifest.name).toBe('Report Writing');
    });

    it('gets by name (case insensitive)', () => {
      const skill = engine.get('Code Review');
      expect(skill).toBeDefined();
      expect(skill?.manifest.id).toBe('code-review');
    });

    it('returns undefined for unknown skill', () => {
      const skill = engine.get('nonexistent-skill');
      expect(skill).toBeUndefined();
    });
  });

  describe('search', () => {
    it('returns all with empty query', () => {
      const result = engine.search({});
      expect(result.total).toBe(7);
    });

    it('finds by keyword in name', () => {
      const result = engine.search({ query: 'Scheduling' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items.some(s => s.manifest.id === 'scheduling')).toBe(true);
    });

    it('finds by keyword in description', () => {
      const result = engine.search({ query: 'anomalies' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items.some(s => s.manifest.id === 'monitoring')).toBe(true);
    });

    it('filters by category', () => {
      const result = engine.search({ category: 'analytics' });
      expect(result.total).toBe(1);
      expect(result.items[0].manifest.id).toBe('data-analysis');
    });

    it('filters by tag', () => {
      const result = engine.search({ tag: 'code-review' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items[0].manifest.id).toBe('code-review');
    });

    it('respects limit and offset', () => {
      const result = engine.search({ limit: 2, offset: 0 });
      expect(result.items).toHaveLength(2);
    });

    it('returns empty for no match', () => {
      const result = engine.search({ query: 'zzzznonexistent' });
      expect(result.total).toBe(0);
      expect(result.items).toHaveLength(0);
    });
  });

  describe('install', () => {
    beforeEach(() => {
      agentConfigStore.save(TEST_AGENT);
    });

    it('installs a skill successfully', () => {
      const result = engine.install('test-agent', 'report-writing');
      expect(result.status).toBe('installed');
      expect(result.installedTools.length).toBeGreaterThan(0);
      expect(result.warnings).toEqual([]);
    });

    it('returns failed for unknown agent', () => {
      const result = engine.install('nonexistent-agent', 'report-writing');
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('not found');
    });

    it('returns failed for unknown skill', () => {
      const result = engine.install('test-agent', 'nonexistent-skill');
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('not found');
    });

    it('returns failed if skill already installed', () => {
      engine.install('test-agent', 'report-writing');
      const result = engine.install('test-agent', 'report-writing');
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('already installed');
    });

    it('adds tools to agent config', () => {
      const result = engine.install('test-agent', 'code-review');
      expect(result.status).toBe('installed');

      const config = agentConfigStore.get('test-agent')!;
      expect(config.toolNames).toContain('fetch-pr-diff');
      expect(config.toolNames).toContain('approve-pr');
      expect(config.toolNames).toContain('search');
      expect(config.toolNames).toContain('calculate');
    });

    it('appends prompt fragments to agent system prompt', () => {
      const result = engine.install('test-agent', 'web-research');
      expect(result.status).toBe('installed');

      const config = agentConfigStore.get('test-agent')!;
      expect(config.systemPrompt).toContain('[Installed Skill: Web Research]');
      expect(config.systemPrompt).toContain('consult multiple sources');
    });

    it('warns when a tool already exists on the agent', () => {
      agentConfigStore.save({ ...TEST_AGENT, id: 'dup-test', toolNames: ['generate-report', 'search'] });
      const result = engine.install('dup-test', 'report-writing');
      expect(result.status).toBe('installed');
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('already configured');
    });

    it('validates output schema', () => {
      const result = engine.install('test-agent', 'report-writing');
      const parsed = SkillInstallResultSchema.safeParse(result);
      expect(parsed.success).toBe(true);
    });

    it('installing multiple skills merges all tools', () => {
      engine.install('test-agent', 'report-writing');
      engine.install('test-agent', 'code-review');

      const config = agentConfigStore.get('test-agent')!;
      expect(config.toolNames).toContain('generate-report');
      expect(config.toolNames).toContain('fetch-pr-diff');
      expect(config.toolNames).toContain('search');
      expect(config.toolNames).toContain('calculate');
    });
  });

  describe('uninstall', () => {
    beforeEach(() => {
      agentConfigStore.save(TEST_AGENT);
    });

    it('uninstalls a skill successfully', () => {
      engine.install('test-agent', 'report-writing');
      const result = engine.uninstall('test-agent', 'report-writing');
      expect(result.status).toBe('uninstalled');
      expect(result.warnings).toEqual([]);
    });

    it('removes skill tools from agent config', () => {
      engine.install('test-agent', 'report-writing');
      const configBefore = agentConfigStore.get('test-agent')!;
      expect(configBefore.toolNames).toContain('generate-report');

      engine.uninstall('test-agent', 'report-writing');
      const configAfter = agentConfigStore.get('test-agent')!;
      expect(configAfter.toolNames).not.toContain('generate-report');
    });

    it('preserves original tools after uninstall', () => {
      engine.install('test-agent', 'report-writing');
      engine.uninstall('test-agent', 'report-writing');

      const config = agentConfigStore.get('test-agent')!;
      expect(config.toolNames).toContain('search');
      expect(config.toolNames).toContain('calculate');
    });

    it('removes prompt fragments from system prompt', () => {
      engine.install('test-agent', 'web-research');
      engine.uninstall('test-agent', 'web-research');

      const config = agentConfigStore.get('test-agent')!;
      expect(config.systemPrompt).not.toContain('[Installed Skill: Web Research]');
    });

    it('returns failed if skill not installed', () => {
      const result = engine.uninstall('test-agent', 'report-writing');
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('not installed');
    });

    it('returns failed for unknown agent', () => {
      const result = engine.uninstall('nonexistent', 'report-writing');
      expect(result.status).toBe('failed');
      expect(result.warnings[0]).toContain('not found');
    });
  });

  describe('getInstalledSkills / getInstalledSkillIds', () => {
    beforeEach(() => {
      agentConfigStore.save(TEST_AGENT);
    });

    it('returns empty for agent with no installs', () => {
      expect(engine.getInstalledSkills('test-agent')).toHaveLength(0);
      expect(engine.getInstalledSkillIds('test-agent')).toHaveLength(0);
    });

    it('returns installed skills after install', () => {
      engine.install('test-agent', 'report-writing');
      const skills = engine.getInstalledSkills('test-agent');
      expect(skills).toHaveLength(1);
      expect(skills[0].manifest.id).toBe('report-writing');

      const ids = engine.getInstalledSkillIds('test-agent');
      expect(ids).toEqual(['report-writing']);
    });

    it('returns multiple installed skills', () => {
      engine.install('test-agent', 'report-writing');
      engine.install('test-agent', 'data-analysis');
      expect(engine.getInstalledSkills('test-agent')).toHaveLength(2);
      expect(engine.getInstalledSkillIds('test-agent').sort()).toEqual(['data-analysis', 'report-writing']);
    });

    it('removes from installed list after uninstall', () => {
      engine.install('test-agent', 'report-writing');
      engine.uninstall('test-agent', 'report-writing');
      expect(engine.getInstalledSkills('test-agent')).toHaveLength(0);
    });
  });

  describe('recommend', () => {
    it('returns top recommendation for monitoring task', () => {
      const recs = engine.recommend('I need to monitor my servers');
      expect(recs.length).toBeGreaterThan(0);
      expect(recs[0].skillId).toBe('monitoring');
    });

    it('returns 3 recommendations by default', () => {
      const recs = engine.recommend('help me with something');
      expect(recs).toHaveLength(3);
    });

    it('respects custom limit', () => {
      const recs = engine.recommend('data analysis', 1);
      expect(recs).toHaveLength(1);
    });

    it('returns default recommendations for empty task', () => {
      const recs = engine.recommend('');
      expect(recs).toHaveLength(3);
    });

    it('returns code review for code-related task', () => {
      const recs = engine.recommend('review my pull request');
      expect(recs[0].skillId).toBe('code-review');
    });
  });

  describe('countInstalls', () => {
    beforeEach(() => {
      agentConfigStore.save(TEST_AGENT);
    });

    it('returns 0 when no installs', () => {
      expect(engine.countInstalls()).toBe(0);
    });

    it('counts installs across agents', () => {
      agentConfigStore.save({ ...TEST_AGENT, id: 'second-agent' });
      engine.install('test-agent', 'report-writing');
      engine.install('test-agent', 'code-review');
      engine.install('second-agent', 'monitoring');
      expect(engine.countInstalls()).toBe(3);
    });

    it('decreases after uninstall', () => {
      engine.install('test-agent', 'report-writing');
      engine.uninstall('test-agent', 'report-writing');
      expect(engine.countInstalls()).toBe(0);
    });
  });

  describe('reset', () => {
    beforeEach(() => {
      agentConfigStore.save(TEST_AGENT);
    });

    it('clears all install mappings', () => {
      engine.install('test-agent', 'report-writing');
      engine.reset();
      expect(engine.countInstalls()).toBe(0);
      expect(engine.getInstalledSkills('test-agent')).toHaveLength(0);
    });
  });
});
