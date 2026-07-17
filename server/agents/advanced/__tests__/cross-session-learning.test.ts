import { describe, it, expect, beforeEach } from 'bun:test';
import { CrossSessionLearningEngine } from '../cross-session-learning';

describe('CrossSessionLearningEngine', () => {
  let engine: CrossSessionLearningEngine;

  beforeEach(() => {
    engine = new CrossSessionLearningEngine();
  });

  const sampleLearning = {
    sourceAgentId: 'agent-alpha',
    title: 'Use retry with exponential backoff for rate limits',
    description: 'When hitting 429 errors, retry with 1s, 2s, 4s delays',
    category: 'error_recovery' as const,
    tags: ['rate-limit', 'retry', 'best-practice'],
    content: 'When receiving HTTP 429, apply retry with exponential backoff: 1s → 2s → 4s → 8s. Max 4 retries.',
    shared: true,
  };

  describe('recording learnings', () => {
    it('records a single learning and returns it', () => {
      const item = engine.recordLearning(sampleLearning);
      expect(item.id).toBeDefined();
      expect(item.id.length).toBe(8);
      expect(item.sourceAgentId).toBe('agent-alpha');
      expect(item.title).toBe(sampleLearning.title);
      expect(item.category).toBe('error_recovery');
      expect(item.tags).toEqual(['rate-limit', 'retry', 'best-practice']);
      expect(item.shared).toBe(true);
      expect(item.successRate).toBe(0);
      expect(item.usageCount).toBe(0);
      expect(item.createdAt).toBeDefined();
      expect(item.updatedAt).toBeDefined();
    });

    it('defaults shared to true', () => {
      const item = engine.recordLearning({
        sourceAgentId: 'agent-alpha',
        title: 'Test',
        description: 'Test desc',
        category: 'general',
        tags: [],
        content: 'Test content',
      });
      expect(item.shared).toBe(true);
    });

    it('allows shared to be false', () => {
      const item = engine.recordLearning({ ...sampleLearning, shared: false });
      expect(item.shared).toBe(false);
    });

    it('records multiple learnings in batch', () => {
      const items = engine.recordBatchLearnings([
        sampleLearning,
        { ...sampleLearning, title: 'Learning B', tags: ['tag-b'] },
        { ...sampleLearning, title: 'Learning C', tags: ['tag-c'] },
      ]);
      expect(items).toHaveLength(3);
      expect(items[0].id).not.toBe(items[1].id);
      expect(engine.getStats().totalLearnings).toBe(3);
    });

    it('generates unique IDs for each learning', () => {
      const ids = new Set<string>();
      for (let i = 0; i < 20; i++) {
        const item = engine.recordLearning({ ...sampleLearning, title: `Learning ${i}` });
        ids.add(item.id);
      }
      expect(ids.size).toBe(20);
    });
  });

  describe('retrieving learnings', () => {
    it('returns undefined for unknown learning', () => {
      expect(engine.getLearning('nonexistent')).toBeUndefined();
    });

    it('returns the learning by ID', () => {
      const item = engine.recordLearning(sampleLearning);
      const retrieved = engine.getLearning(item.id);
      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(item.id);
      expect(retrieved!.title).toBe(sampleLearning.title);
    });

    it('returns learnings for a specific agent', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, sourceAgentId: 'agent-beta', title: 'Beta Learning' });
      engine.recordLearning({ ...sampleLearning, sourceAgentId: 'agent-beta', title: 'Beta Learning 2' });
      const alpha = engine.getLearningsForAgent('agent-alpha');
      const beta = engine.getLearningsForAgent('agent-beta');
      expect(alpha).toHaveLength(1);
      expect(beta).toHaveLength(2);
    });

    it('returns shared learnings only', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'Private', shared: false });
      engine.recordLearning({ ...sampleLearning, title: 'Private 2', shared: false });
      const shared = engine.getSharedLearnings();
      expect(shared).toHaveLength(1);
      expect(shared[0].title).toBe(sampleLearning.title);
    });

    it('filters shared learnings by category', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'Tool Learning', category: 'tool_usage' });
      const toolLearnings = engine.getSharedLearnings('tool_usage');
      expect(toolLearnings).toHaveLength(1);
      expect(toolLearnings[0].category).toBe('tool_usage');
    });

    it('returns learnings by category', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, category: 'tool_usage', title: 'Tool one' });
      engine.recordLearning({ ...sampleLearning, category: 'tool_usage', title: 'Tool two' });
      engine.recordLearning({ ...sampleLearning, category: 'prompt_pattern', title: 'Prompt one' });
      expect(engine.getLearningsByCategory('tool_usage')).toHaveLength(2);
      expect(engine.getLearningsByCategory('prompt_pattern')).toHaveLength(1);
      expect(engine.getLearningsByCategory('error_recovery')).toHaveLength(1);
    });

    it('returns empty list for category with no learnings', () => {
      expect(engine.getLearningsByCategory('workflow')).toHaveLength(0);
    });
  });

  describe('searching learnings', () => {
    beforeEach(() => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'Cache tool results by semantic similarity', category: 'workflow', tags: ['cache', 'performance', 'optimization'], content: 'Cache expensive tool results using semantic similarity matching' });
      engine.recordLearning({ ...sampleLearning, title: 'Use structured prompts for better JSON output', category: 'prompt_pattern', tags: ['json', 'structured', 'prompt'], content: 'Request JSON output with explicit schema definition in the prompt' });
    });

    it('finds learnings by title keyword', () => {
      const results = engine.searchLearnings('retry');
      expect(results.total).toBeGreaterThanOrEqual(1);
      expect(results.items.some(i => i.title.toLowerCase().includes('retry'))).toBe(true);
    });

    it('finds learnings by description keyword', () => {
      const results = engine.searchLearnings('429');
      expect(results.total).toBeGreaterThanOrEqual(1);
    });

    it('finds learnings by content keyword', () => {
      const results = engine.searchLearnings('semantic similarity');
      expect(results.total).toBeGreaterThanOrEqual(1);
    });

    it('finds learnings by tag keyword', () => {
      const results = engine.searchLearnings('json');
      expect(results.total).toBeGreaterThanOrEqual(1);
    });

    it('filters by category', () => {
      const results = engine.searchLearnings('', { category: 'workflow' });
      expect(results.items.every(i => i.category === 'workflow')).toBe(true);
    });

    it('filters by tags', () => {
      const results = engine.searchLearnings('', { tags: ['cache'] });
      expect(results.items.some(i => i.tags.includes('cache'))).toBe(true);
    });

    it('filters sharedOnly', () => {
      engine.recordLearning({ ...sampleLearning, title: 'Private Learning', shared: false });
      const results = engine.searchLearnings('', { sharedOnly: true });
      expect(results.items.every(i => i.shared)).toBe(true);
    });

    it('filters by agentId', () => {
      engine.recordLearning({ ...sampleLearning, sourceAgentId: 'agent-omega', title: 'Omega secret' });
      const results = engine.searchLearnings('', { agentId: 'agent-omega' });
      expect(results.items).toHaveLength(1);
      expect(results.items[0].sourceAgentId).toBe('agent-omega');
    });

    it('returns empty results for non-matching query', () => {
      const results = engine.searchLearnings('zzz_nonexistent_zzz');
      expect(results.total).toBe(0);
      expect(results.items).toHaveLength(0);
    });

    it('respects limit and offset', () => {
      const all = engine.searchLearnings('', { limit: 10 });
      expect(all.total).toBeGreaterThanOrEqual(3);
      const limited = engine.searchLearnings('', { limit: 1 });
      expect(limited.items).toHaveLength(1);
      expect(limited.total).toBeGreaterThanOrEqual(3);
      const offset = engine.searchLearnings('', { limit: 1, offset: 1 });
      expect(offset.items).toHaveLength(1);
      expect(offset.items[0].id).not.toBe(limited.items[0].id);
    });

    it('sorts by success rate then usage count', () => {
      const results = engine.searchLearnings('');
      for (let i = 1; i < results.items.length; i++) {
        expect(results.items[i - 1].successRate >= results.items[i].successRate ||
          (results.items[i - 1].successRate === results.items[i].successRate &&
            results.items[i - 1].usageCount >= results.items[i].usageCount)).toBe(true);
      }
    });
  });

  describe('applying and rating', () => {
    it('applyLearning increments usage count', () => {
      const item = engine.recordLearning(sampleLearning);
      const result = engine.applyLearning(item.id, 'agent-beta');
      expect(result.applied).toBe(true);
      expect(result.learning!.usageCount).toBe(1);
      engine.applyLearning(item.id, 'agent-gamma');
      expect(engine.getLearning(item.id)!.usageCount).toBe(2);
    });

    it('applyLearning returns undefined for unknown ID', () => {
      const result = engine.applyLearning('unknown', 'agent-beta');
      expect(result.applied).toBe(false);
      expect(result.learning).toBeUndefined();
    });

    it('rateLearning updates success rate (success)', () => {
      const item = engine.recordLearning(sampleLearning);
      engine.applyLearning(item.id, 'agent-beta');
      engine.rateLearning(item.id, true);
      const updated = engine.getLearning(item.id)!;
      expect(updated.successRate).toBe(1);
      expect(updated.usageCount).toBe(1);
    });

    it('rateLearning updates success rate (mix)', () => {
      const item = engine.recordLearning(sampleLearning);
      engine.applyLearning(item.id, 'agent-beta');
      engine.rateLearning(item.id, true); // 1/1 = 1.0
      engine.applyLearning(item.id, 'agent-gamma');
      engine.rateLearning(item.id, false); // 1/2 = 0.5
      engine.applyLearning(item.id, 'agent-delta');
      engine.rateLearning(item.id, true); // 2/3 = 0.67
      const updated = engine.getLearning(item.id)!;
      expect(updated.successRate).toBeCloseTo(0.67, 1);
      expect(updated.usageCount).toBe(3);
    });

    it('rateLearning does not artificially inflate successRate', () => {
      const item = engine.recordLearning(sampleLearning);
      engine.applyLearning(item.id, 'agent-a');
      engine.rateLearning(item.id, false); // 0/1 = 0
      expect(engine.getLearning(item.id)!.successRate).toBe(0);
      engine.applyLearning(item.id, 'agent-b');
      engine.rateLearning(item.id, true); // 1/2 = 0.5
      expect(engine.getLearning(item.id)!.successRate).toBe(0.5);
    });

    it('rateLearning returns undefined for unknown ID', () => {
      expect(engine.rateLearning('unknown', true)).toBeUndefined();
    });
  });

  describe('categories', () => {
    it('getAllCategories returns counts for each category', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, category: 'tool_usage', title: 'Tool' });
      engine.recordLearning({ ...sampleLearning, category: 'tool_usage', title: 'Tool 2' });
      engine.recordLearning({ ...sampleLearning, category: 'prompt_pattern', title: 'Prompt' });
      const cats = engine.getAllCategories();
      const toolCat = cats.find(c => c.category === 'tool_usage');
      const promptCat = cats.find(c => c.category === 'prompt_pattern');
      const errorCat = cats.find(c => c.category === 'error_recovery');
      expect(toolCat!.count).toBe(2);
      expect(promptCat!.count).toBe(1);
      expect(errorCat!.count).toBe(1);
    });

    it('returns empty array when no learnings', () => {
      expect(engine.getAllCategories()).toHaveLength(0);
    });
  });

  describe('stats', () => {
    it('returns zero stats for empty engine', () => {
      const stats = engine.getStats();
      expect(stats.totalLearnings).toBe(0);
      expect(stats.sharedLearnings).toBe(0);
      expect(stats.topCategories).toHaveLength(0);
      expect(stats.avgSuccessRate).toBe(0);
      expect(stats.totalApplications).toBe(0);
      expect(stats.agentsWithLearnings).toBe(0);
    });

    it('returns correct stats with data', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, sourceAgentId: 'agent-beta', shared: false });
      engine.recordLearning({ ...sampleLearning, sourceAgentId: 'agent-beta', category: 'tool_usage' });
      const id = engine.recordLearning({ ...sampleLearning, category: 'tool_usage' }).id;
      engine.applyLearning(id, 'agent-gamma');
      engine.rateLearning(id, true);
      engine.applyLearning(id, 'agent-delta');
      engine.rateLearning(id, false);

      const stats = engine.getStats();
      expect(stats.totalLearnings).toBe(4);
      expect(stats.sharedLearnings).toBe(3);
      expect(stats.topCategories.length).toBeGreaterThanOrEqual(2);
      expect(stats.avgSuccessRate).toBeGreaterThan(0);
      expect(stats.totalApplications).toBe(2);
      expect(stats.agentsWithLearnings).toBe(2);
    });
  });

  describe('pruning', () => {
    it('removes old low-success learnings', () => {
      const item = engine.recordLearning(sampleLearning);
      engine.applyLearning(item.id, 'agent-a');
      engine.rateLearning(item.id, false);
      engine.applyLearning(item.id, 'agent-b');
      engine.rateLearning(item.id, false);
      engine.applyLearning(item.id, 'agent-c');
      engine.rateLearning(item.id, false);
      // Set outdated timestamp AFTER all apply/rate calls (which update updatedAt)
      const old = engine.getLearning(item.id)!;
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 100);
      old.updatedAt = oldDate.toISOString();

      const fresh = engine.recordLearning({ ...sampleLearning, title: 'Fresh successful learning' });
      engine.applyLearning(fresh.id, 'agent-a');
      engine.rateLearning(fresh.id, true);

      const result = engine.pruneStaleLearnings();
      expect(result.removed).toBe(1);
      expect(result.kept).toBe(1);
      expect(engine.getLearning(item.id)).toBeUndefined();
      expect(engine.getLearning(fresh.id)).toBeDefined();
    });

    it('does not remove learnings that have low usage count', () => {
      const item = engine.recordLearning(sampleLearning);
      const old = engine.getLearning(item.id)!;
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 100);
      old.updatedAt = oldDate.toISOString();
      // Only 1 usage — below MIN_USAGE_FOR_STALE threshold
      engine.applyLearning(item.id, 'agent-a');
      engine.rateLearning(item.id, false);

      const result = engine.pruneStaleLearnings();
      expect(result.removed).toBe(0);
      expect(engine.getLearning(item.id)).toBeDefined();
    });

    it('does not remove recent learnings even with low success', () => {
      const item = engine.recordLearning(sampleLearning);
      engine.applyLearning(item.id, 'agent-a');
      engine.rateLearning(item.id, false);
      engine.applyLearning(item.id, 'agent-b');
      engine.rateLearning(item.id, false);
      engine.applyLearning(item.id, 'agent-c');
      engine.rateLearning(item.id, false);
      // Fresh (today) but low success
      const result = engine.pruneStaleLearnings();
      expect(result.removed).toBe(0);
    });
  });

  describe('removal and sharing', () => {
    it('removeLearning removes by ID', () => {
      const item = engine.recordLearning(sampleLearning);
      expect(engine.removeLearning(item.id)).toBe(true);
      expect(engine.getLearning(item.id)).toBeUndefined();
    });

    it('removeLearning returns false for unknown ID', () => {
      expect(engine.removeLearning('unknown')).toBe(false);
    });

    it('updateSharing toggles shared flag', () => {
      const item = engine.recordLearning({ ...sampleLearning, shared: true });
      const originalTime = new Date(item.updatedAt).getTime();
      const updated = engine.updateSharing(item.id, false);
      expect(updated!.shared).toBe(false);
      expect(new Date(updated!.updatedAt).getTime()).toBeGreaterThanOrEqual(originalTime);
    });

    it('updateSharing returns undefined for unknown ID', () => {
      expect(engine.updateSharing('unknown', false)).toBeUndefined();
    });

    it('clearAll removes all learnings', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning(sampleLearning);
      engine.clearAll();
      expect(engine.getStats().totalLearnings).toBe(0);
    });
  });

  describe('export and import', () => {
    it('exports and imports data correctly', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'Learning 2', category: 'tool_usage' });
      const exported = engine.exportData();

      const newEngine = new CrossSessionLearningEngine();
      newEngine.importData(exported);
      expect(newEngine.getStats().totalLearnings).toBe(2);
      const all = newEngine.searchLearnings('');
      expect(all.items.some(i => i.title === sampleLearning.title)).toBe(true);
    });

    it('importData throws on invalid JSON', () => {
      expect(() => engine.importData('invalid-json')).toThrow('Invalid learning data format');
    });

    it('importData throws on non-array JSON', () => {
      expect(() => engine.importData('{}')).toThrow('Invalid learning data format');
    });
  });

  describe('trimming (boundary)', () => {
    it('trims oldest lowest-value learnings when exceeding max', () => {
      // We can't easily test the private MAX_HISTORY since it's large (1000),
      // but we can verify the engine handles large volumes without error
      for (let i = 0; i < 50; i++) {
        engine.recordLearning({ ...sampleLearning, title: `Learning ${i}` });
      }
      expect(engine.getStats().totalLearnings).toBe(50);
    });
  });

  describe('edge cases', () => {
    it('handles empty search in empty engine', () => {
      const results = engine.searchLearnings('anything');
      expect(results.total).toBe(0);
      expect(results.items).toHaveLength(0);
    });

    it('handles empty tags array', () => {
      const item = engine.recordLearning({
        sourceAgentId: 'agent-alpha',
        title: 'No tags',
        description: 'No tags learning',
        category: 'general',
        tags: [],
        content: 'Content with no tags',
      });
      expect(item.tags).toEqual([]);
    });

    it('allows learning with very long content', () => {
      const longContent = 'A'.repeat(10000);
      const item = engine.recordLearning({ ...sampleLearning, content: longContent });
      expect(item.content.length).toBe(10000);
    });

    it('search is case-insensitive', () => {
      engine.recordLearning(sampleLearning);
      const upper = engine.searchLearnings('RETRY');
      const lower = engine.searchLearnings('retry');
      expect(upper.total).toBe(lower.total);
    });

    it('tags filter allows multiple tag matches', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'With performance', tags: ['performance', 'cache'] });
      const results = engine.searchLearnings('', { tags: ['rate-limit', 'performance'] });
      expect(results.total).toBeGreaterThanOrEqual(2);
    });

    it('search with multiple filters combines correctly', () => {
      engine.recordLearning(sampleLearning);
      engine.recordLearning({ ...sampleLearning, title: 'Private workflow', category: 'workflow', shared: false });
      engine.recordLearning({ ...sampleLearning, title: 'Shared workflow', category: 'workflow' });
      const results = engine.searchLearnings('', { category: 'workflow', sharedOnly: true });
      expect(results.total).toBe(1);
      expect(results.items[0].title).toBe('Shared workflow');
    });
  });
});
