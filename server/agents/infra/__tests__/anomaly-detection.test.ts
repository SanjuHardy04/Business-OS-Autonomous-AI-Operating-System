import { describe, it, expect, beforeEach } from 'vitest';
import { AnomalyEngine, AnomalyEventSchema, EngineStatsSchema } from '../anomaly-detection';
import type { DetectorInput } from '../anomaly-detection';

function makeInput(overrides: Partial<DetectorInput> = {}): DetectorInput {
  return {
    agentId: 'agent-1',
    cost: 0,
    latencyMs: 100,
    success: true,
    toolCalls: 3,
    tokensIn: 500,
    tokensOut: 200,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

describe('AnomalyEngine', () => {
  let engine: AnomalyEngine;

  beforeEach(() => {
    engine = new AnomalyEngine({ globalCooldownMs: 0 });
  });

  describe('costSpikeDetector', () => {
    it('fires on cost spike above threshold', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      const current = makeInput({ cost: 8 });
      const events = engine.check('agent-1', current, history);
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].detectorId).toBe('costSpike');
      expect(events[0].severity).toBe('critical');
    });

    it('does not fire when cost is normal', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      const current = makeInput({ cost: 0.6 });
      const events = engine.check('agent-1', current, history);
      expect(events.length).toBe(0);
    });

    it('respects disabled config', () => {
      engine.setConfig('agent-1', { costSpike: { ...engine.getConfigForAgent('agent-1').costSpike, enabled: false } });
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      const current = makeInput({ cost: 20 });
      const events = engine.check('agent-1', current, history);
      expect(events.length).toBe(0);
    });
  });

  describe('errorSurgeDetector', () => {
    it('fires on error rate surge', () => {
      engine.setConfig('agent-1', { errorSurge: { ...engine.getConfigForAgent('agent-1').errorSurge, sensitivity: 0, windowSize: 10 } });
      const history = Array.from({ length: 20 }, () => makeInput({ success: true }));
      const current = makeInput({ success: false });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'errorSurge')).toBe(true);
    });

    it('does not fire on low error rate', () => {
      const history = Array.from({ length: 50 }, () => makeInput({ success: true }));
      const current = makeInput({ success: true });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'errorSurge')).toBe(false);
    });
  });

  describe('latencyJumpDetector', () => {
    it('fires on latency jump', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ latencyMs: 50 }));
      const current = makeInput({ latencyMs: 500 });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'latencyJump')).toBe(true);
    });

    it('does not fire on normal latency', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ latencyMs: 50 }));
      const current = makeInput({ latencyMs: 60 });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'latencyJump')).toBe(false);
    });
  });

  describe('toolCallDriftDetector', () => {
    it('fires on high tool call count', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ toolCalls: 2 }));
      const current = makeInput({ toolCalls: 30 });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'toolCallDrift')).toBe(true);
    });

    it('does not fire on normal tool calls', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ toolCalls: 3 }));
      const current = makeInput({ toolCalls: 3 });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'toolCallDrift')).toBe(false);
    });
  });

  describe('volumeDropDetector', () => {
    it('fires on sudden activity drop', () => {
      const activeHistory = Array.from({ length: 20 }, () => makeInput({ cost: 1, latencyMs: 100, toolCalls: 5 }));
      const recentIdle = Array.from({ length: 3 }, () => makeInput({ cost: 0, latencyMs: 0, toolCalls: 0 }));
      const current = makeInput({ cost: 0, latencyMs: 0, toolCalls: 0 });
      const events = engine.check('agent-1', current, [...recentIdle, ...activeHistory]);
      const hasVolume = events.some(e => e.detectorId === 'volumeDrop');
      expect(hasVolume).toBe(true);
    });

    it('does not fire when agent was already idle', () => {
      const history = Array.from({ length: 20 }, () => makeInput({ cost: 0, latencyMs: 0, toolCalls: 0 }));
      const current = makeInput({ cost: 0, latencyMs: 0, toolCalls: 0 });
      const events = engine.check('agent-1', current, history);
      expect(events.some(e => e.detectorId === 'volumeDrop')).toBe(false);
    });
  });

  describe('event lifecycle', () => {
    it('stores events and returns them', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      const current = makeInput({ cost: 8 });
      engine.check('agent-1', current, history);
      const events = engine.getEvents();
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].id).toBeDefined();
      expect(events[0].detectorId).toBe('costSpike');
    });

    it('acknowledges events', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const events = engine.getEvents();
      const ok = engine.acknowledge(events[0].id, 'test-user');
      expect(ok).toBe(true);
      const updated = engine.getEvents();
      expect(updated[0].acknowledged).toBe(true);
      expect(updated[0].acknowledgedBy).toBe('test-user');
    });

    it('returns false for unknown event id', () => {
      expect(engine.acknowledge('nonexistent')).toBe(false);
    });

    it('filters events by agentId', () => {
      engine.check('agent-1', makeInput({ cost: 8, agentId: 'agent-1' }), Array.from({ length: 10 }, () => makeInput({ cost: 0.5, agentId: 'agent-1' })));
      engine.check('agent-2', makeInput({ cost: 9, agentId: 'agent-2' }), Array.from({ length: 10 }, () => makeInput({ cost: 0.5, agentId: 'agent-2' })));
      const agent1Events = engine.getEvents({ agentId: 'agent-1' });
      expect(agent1Events.every(e => e.agentId === 'agent-1')).toBe(true);
    });

    it('filters by severity', () => {
      engine.setConfig('agent-1', { costSpike: { ...engine.getConfigForAgent('agent-1').costSpike, thresholdMultiplier: 2, sensitivity: 1 } });
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 3 }), history);
      const critical = engine.getEvents({ severity: 'critical' });
      expect(critical.length).toBeGreaterThan(0);
    });

    it('filters by since timestamp', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const since = new Date(Date.now() + 3600000).toISOString();
      const events = engine.getEvents({ since });
      expect(events.length).toBe(0);
    });

    it('limits results', () => {
      engine.setConfig('agent-1', { costSpike: { ...engine.getConfigForAgent('agent-1').costSpike, cooldownMs: 0 } });
      Array.from({ length: 5 }, () => {
        engine.check('agent-1', makeInput({ cost: 8 }), Array.from({ length: 10 }, () => makeInput({ cost: 0.5 })));
      });
      const limited = engine.getEvents({ limit: 2 });
      expect(limited.length).toBeLessThanOrEqual(2);
    });
  });

  describe('config management', () => {
    it('returns default config for unknown agent', () => {
      const config = engine.getConfigForAgent('unknown');
      expect(config.costSpike.enabled).toBe(true);
      expect(config.costSpike.sensitivity).toBe(0.5);
    });

    it('sets and retrieves per-agent config', () => {
      engine.setConfig('agent-1', { costSpike: { enabled: true, sensitivity: 0.9, windowSize: 100, thresholdMultiplier: 4, cooldownMs: 10000 } });
      const config = engine.getConfigForAgent('agent-1');
      expect(config.costSpike.sensitivity).toBe(0.9);
    });

    it('removes config', () => {
      engine.setConfig('agent-1', {});
      expect(engine.removeConfig('agent-1')).toBe(true);
      expect(engine.removeConfig('agent-1')).toBe(false);
    });
  });

  describe('stats and health', () => {
    it('returns valid stats', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const stats = engine.getStats();
      expect(EngineStatsSchema.parse(stats)).toBeDefined();
      expect(stats.totalEvents).toBeGreaterThan(0);
    });

    it('returns health', () => {
      const health = engine.health();
      expect(health.status).toBe('healthy');
      expect(health.uptimeMs).toBeGreaterThanOrEqual(0);
    });
  });

  describe('export/import', () => {
    it('exports and imports data', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const exported = engine.exportData();
      expect(exported.events.length).toBeGreaterThan(0);

      const engine2 = new AnomalyEngine();
      const count = engine2.importData(exported);
      expect(count).toBe(exported.events.length);
      expect(engine2.getEvents().length).toBe(exported.events.length);
    });
  });

  describe('clear resolved', () => {
    it('removes acknowledged events', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const events = engine.getEvents();
      engine.acknowledge(events[0].id);
      const cleared = engine.clearResolved();
      expect(cleared).toBe(1);
      expect(engine.getEvents().length).toBe(0);
    });
  });

  describe('event schema validation', () => {
    it('valid event passes schema', () => {
      const history = Array.from({ length: 10 }, () => makeInput({ cost: 0.5 }));
      engine.check('agent-1', makeInput({ cost: 8 }), history);
      const events = engine.getEvents();
      const parsed = AnomalyEventSchema.safeParse(events[0]);
      expect(parsed.success).toBe(true);
    });
  });
});
