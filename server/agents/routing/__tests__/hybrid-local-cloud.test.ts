import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { HybridLocalCloud, ESCALATION_TASK_TYPES } from '../hybrid-local-cloud';
import { resetModelProviders } from '../../../ai/model-router';
import { responseCache } from '../../../ai/response-cache';
import * as router from '../../../ai/router';

const LOCAL = { provider: 'openai', model: 'gpt-5.4-nano', label: 'local-nano' };
const CLOUD = { provider: 'anthropic', model: 'claude-sonnet-5', label: 'cloud-sonnet' };

describe('HybridLocalCloud', () => {
  beforeEach(() => {
    resetModelProviders();
    responseCache.reset();
    vi.spyOn(router, 'generate').mockRejectedValue(new Error('mock provider failure'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores local and cloud targets', () => {
    const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
    expect(h.local.model).toBe('gpt-5.4-nano');
    expect(h.cloud.model).toBe('claude-sonnet-5');
  });

  it('defaults to maxPromptLength 4000', () => {
    const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
    expect(h.maxPromptLength).toBe(4000);
  });

  it('setter updates maxPromptLength', () => {
    const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
    h.maxPromptLength = 8000;
    expect(h.maxPromptLength).toBe(8000);
  });

  it('custom config overrides defaults', () => {
    const h = new HybridLocalCloud({
      local: LOCAL,
      cloud: CLOUD,
      maxPromptLength: 1000,
      autoEscalate: false,
    });
    expect(h.maxPromptLength).toBe(1000);
    expect(h['config'].autoEscalate).toBe(false);
  });

  it('ESCALATION_TASK_TYPES includes complex and long', () => {
    expect(ESCALATION_TASK_TYPES).toContain('complex');
    expect(ESCALATION_TASK_TYPES).toContain('long');
  });

  describe('shouldEscalate', () => {
    it('does not escalate for short prompt with no task type', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD, maxPromptLength: 100 });
      const d = h.shouldEscalate('hello');
      expect(d.escalated).toBe(false);
      expect(d.targetModel).toBe('gpt-5.4-nano');
    });

    it('escalates when prompt exceeds maxPromptLength', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD, maxPromptLength: 10 });
      const d = h.shouldEscalate('this is a long prompt that exceeds the limit');
      expect(d.escalated).toBe(true);
      expect(d.reason).toContain('exceeds threshold');
      expect(d.targetModel).toBe('claude-sonnet-5');
    });

    it('escalates for complex task type', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
      const d = h.shouldEscalate('analyze this', 'complex');
      expect(d.escalated).toBe(true);
      expect(d.reason).toContain('cloud model');
      expect(d.targetModel).toBe('claude-sonnet-5');
    });

    it('escalates for long task type', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
      const d = h.shouldEscalate('write report', 'long');
      expect(d.escalated).toBe(true);
    });

    it('does not escalate for micro task type', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
      const d = h.shouldEscalate('say hi', 'micro');
      expect(d.escalated).toBe(false);
    });

    it('does not escalate for brief task type', () => {
      const h = new HybridLocalCloud({ local: LOCAL, cloud: CLOUD });
      const d = h.shouldEscalate('quick summary', 'brief');
      expect(d.escalated).toBe(false);
    });
  });

  describe('generate', () => {
    it('throws when both local and cloud fail', async () => {
      const h = new HybridLocalCloud({
        local: { provider: 'nonexistent-fake', model: 'fake', label: 'local-fake' },
        cloud: { provider: 'nonexistent-fake', model: 'fake2', label: 'cloud-fake' },
        autoEscalate: false,
        maxPromptLength: 99999,
      });
      await expect(h.generate('hello')).rejects.toThrow();
    });

    it('auto-escalation path throws when cloud unavailable', async () => {
      const h = new HybridLocalCloud({
        local: LOCAL,
        cloud: { provider: 'nonexistent-fake', model: 'fake', label: 'cloud-fake' },
      });
      await expect(h.generate('big task', 'complex')).rejects.toThrow();
    });
  });

  describe('generateStream', () => {
    it('yields hybrid_local_start and error events on local-only run', async () => {
      const h = new HybridLocalCloud({
        local: { provider: 'nonexistent-fake', model: 'fake', label: 'local-fake' },
        cloud: { provider: 'nonexistent-fake', model: 'fake2', label: 'cloud-fake' },
        maxPromptLength: 99999,
      });
      const events: unknown[] = [];
      for await (const event of h.generateStream('hi')) {
        events.push(event);
      }
      const types = events.map((e: any) => e.type);
      expect(types).toContain('hybrid_local_start');
      expect(types.some(t => t === 'error' || t === 'hybrid_local_failed')).toBe(true);
    });

    it('yields hybrid_escalated for complex type', async () => {
      const h = new HybridLocalCloud({
        local: { provider: 'nonexistent-fake', model: 'fake', label: 'local-fake' },
        cloud: { provider: 'nonexistent-fake', model: 'fake2', label: 'cloud-fake' },
      });
      let hadEscalated = false;
      for await (const event of h.generateStream('analyze', undefined, 'complex')) {
        if ((event as any).type === 'hybrid_escalated') hadEscalated = true;
      }
      expect(hadEscalated).toBe(true);
    });
  });
});
