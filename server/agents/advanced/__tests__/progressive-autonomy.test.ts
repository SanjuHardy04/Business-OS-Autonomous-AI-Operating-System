import { describe, it, expect, beforeEach } from 'bun:test';
import {
  ProgressiveAutonomyManager,
  PROMOTION_THRESHOLDS,
  AUTONOMY_LABELS,
} from '../progressive-autonomy';

describe('ProgressiveAutonomyManager — defaults', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('starts new agents at L1 (Constrained)', () => {
    expect(manager.getLevel('agent-a')).toBe(1);
  });

  it('returns default record for unknown agent without side effects', () => {
    const rec = manager.getRecord('agent-x');
    expect(rec.agentId).toBe('agent-x');
    expect(rec.level).toBe(1);
    expect(rec.successfulRuns).toBe(0);
    expect(rec.failedRuns).toBe(0);
    expect(rec.totalRuns).toBe(0);
    expect(rec.manualOverride).toBe(false);
  });

  it('caches record after first access', () => {
    const r1 = manager.getRecord('agent-a');
    r1.successfulRuns = 10;
    const r2 = manager.getRecord('agent-a');
    expect(r2.successfulRuns).toBe(10);
  });

  it('promotion thresholds are in order', () => {
    expect(PROMOTION_THRESHOLDS[1]).toBe(25);
    expect(PROMOTION_THRESHOLDS[2]).toBe(50);
    expect(PROMOTION_THRESHOLDS[3]).toBe(75);
    expect(PROMOTION_THRESHOLDS[4]).toBe(100);
    expect(PROMOTION_THRESHOLDS[5]).toBeNull();
  });
});

describe('ProgressiveAutonomyManager — best case promotion path', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('promotes L1 → L2 after 25 successful runs', () => {
    for (let i = 0; i < 25; i++) {
      manager.recordRun('agent-a', true);
    }
    const result = manager.checkPromotion('agent-a');
    expect(result.promoted).toBe(true);
    expect(result.fromLevel).toBe(1);
    expect(result.toLevel).toBe(2);
    expect(manager.getLevel('agent-a')).toBe(2);
  });

  it('promotes all the way to L5 with enough runs', () => {
    for (let i = 0; i < 250; i++) {
      manager.recordRun('agent-a', true);
    }
    let promoted: string[] = [];
    for (let level = 1; level <= 4; level++) {
      const result = manager.checkPromotion('agent-a');
      if (result.promoted) promoted.push(`L${result.fromLevel}→L${result.toLevel}`);
    }
    expect(manager.getLevel('agent-a')).toBe(5);
    expect(promoted.length).toBeGreaterThanOrEqual(1);
  });

  it('records promotedAt timestamps on promotion', () => {
    for (let i = 0; i < 25; i++) manager.recordRun('agent-a', true);
    manager.checkPromotion('agent-a');
    const rec = manager.getRecord('agent-a');
    expect(rec.promotedAt[1]).toBeNull();
    expect(rec.promotedAt[2]).toBeTruthy();
  });

  it('does not promote before threshold is met', () => {
    for (let i = 0; i < 24; i++) manager.recordRun('agent-a', true);
    const result = manager.checkPromotion('agent-a');
    expect(result.promoted).toBe(false);
    expect(manager.getLevel('agent-a')).toBe(1);
  });

  it('does not promote from L5 (max level)', () => {
    manager.forceLevel('agent-a', 5);
    const result = manager.checkPromotion('agent-a');
    expect(result.promoted).toBe(false);
    expect(result.reason).toContain('maximum autonomy');
  });
});

describe('ProgressiveAutonomyManager — L1 (Constrained)', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('requires approval for all risk levels at L1', () => {
    const check = manager.requiresApproval('agent-a', 'low');
    expect(check.requiresApproval).toBe(true);
    expect(check.level).toBe(1);
    expect(manager.requiresApproval('agent-a', 'critical').requiresApproval).toBe(true);
    expect(manager.requiresApproval('agent-a', 'medium').requiresApproval).toBe(true);
    expect(manager.requiresApproval('agent-a', 'high').requiresApproval).toBe(true);
  });
});

describe('ProgressiveAutonomyManager — L2 (Cautious)', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
    manager.forceLevel('agent-a', 2);
  });

  it('requires approval for high and critical risks', () => {
    expect(manager.requiresApproval('agent-a', 'high').requiresApproval).toBe(true);
    expect(manager.requiresApproval('agent-a', 'critical').requiresApproval).toBe(true);
  });

  it('auto-approves low and medium risks', () => {
    expect(manager.requiresApproval('agent-a', 'low').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'medium').requiresApproval).toBe(false);
  });
});

describe('ProgressiveAutonomyManager — L3 (Trusted)', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
    manager.forceLevel('agent-a', 3);
  });

  it('requires approval only for critical risks', () => {
    expect(manager.requiresApproval('agent-a', 'critical').requiresApproval).toBe(true);
    expect(manager.requiresApproval('agent-a', 'high').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'medium').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'low').requiresApproval).toBe(false);
  });
});

describe('ProgressiveAutonomyManager — L4 (Almost Autonomous)', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
    manager.forceLevel('agent-a', 4);
  });

  it('auto-approves all risks without approval', () => {
    expect(manager.requiresApproval('agent-a', 'critical').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'low').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'high').requiresApproval).toBe(false);
  });
});

describe('ProgressiveAutonomyManager — L5 (Full Autonomy)', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
    manager.forceLevel('agent-a', 5);
  });

  it('requires no approval for any tool', () => {
    expect(manager.requiresApproval('agent-a', 'critical').requiresApproval).toBe(false);
    expect(manager.requiresApproval('agent-a', 'low').requiresApproval).toBe(false);
    const check = manager.requiresApproval('agent-a', 'critical');
    expect(check.reason).toContain('Full Autonomy');
  });
});

describe('ProgressiveAutonomyManager — manual override', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('forceLevel sets level and marks manualOverride', () => {
    const rec = manager.forceLevel('agent-a', 4);
    expect(manager.getLevel('agent-a')).toBe(4);
    expect(rec.manualOverride).toBe(true);
  });

  it('manual override prevents auto-promotion', () => {
    manager.forceLevel('agent-a', 2);
    for (let i = 0; i < 100; i++) manager.recordRun('agent-a', true);
    const result = manager.checkPromotion('agent-a');
    expect(result.promoted).toBe(false);
    expect(result.reason).toContain('Manual override active');
  });

  it('clearManualOverride re-enables auto-promotion', () => {
    manager.forceLevel('agent-a', 2);
    manager.clearManualOverride('agent-a');
    const rec = manager.getRecord('agent-a');
    expect(rec.manualOverride).toBe(false);
  });

  it('forceLevel records promotedAt timestamp', () => {
    const rec = manager.forceLevel('agent-b', 3);
    expect(rec.promotedAt[3]).toBeTruthy();
  });
});

describe('ProgressiveAutonomyManager — reset', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('resetAgent clears all progress', () => {
    manager.forceLevel('agent-a', 4);
    for (let i = 0; i < 50; i++) manager.recordRun('agent-a', true);
    manager.resetAgent('agent-a');
    const rec = manager.getRecord('agent-a');
    expect(rec.level).toBe(1);
    expect(rec.successfulRuns).toBe(0);
    expect(rec.totalRuns).toBe(0);
    expect(rec.manualOverride).toBe(false);
  });
});

describe('ProgressiveAutonomyManager — recordRun', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('increments successfulRuns on success', () => {
    manager.recordRun('agent-a', true);
    const rec = manager.getRecord('agent-a');
    expect(rec.successfulRuns).toBe(1);
    expect(rec.totalRuns).toBe(1);
    expect(rec.failedRuns).toBe(0);
  });

  it('increments failedRuns on failure', () => {
    manager.recordRun('agent-a', false);
    const rec = manager.getRecord('agent-a');
    expect(rec.failedRuns).toBe(1);
    expect(rec.totalRuns).toBe(1);
    expect(rec.successfulRuns).toBe(0);
  });

  it('sets lastRunAt timestamp', () => {
    manager.recordRun('agent-a', true);
    const rec = manager.getRecord('agent-a');
    expect(rec.lastRunAt).toBeTruthy();
    expect(new Date(rec.lastRunAt!).getTime()).toBeLessThanOrEqual(Date.now());
  });
});

describe('ProgressiveAutonomyManager — getPromotionPath', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('returns 5 levels for a new agent', () => {
    const path = manager.getPromotionPath('agent-a');
    expect(path).toHaveLength(5);
    expect(path[0].achieved).toBe(true);  // L1 always achieved
    expect(path[1].achieved).toBe(false); // L2 not yet
    expect(path[4].label).toBe('Full Autonomy');
  });

  it('marks higher levels as achieved after promotion', () => {
    manager.forceLevel('agent-a', 4);
    const path = manager.getPromotionPath('agent-a');
    expect(path[0].achieved).toBe(true);
    expect(path[1].achieved).toBe(true);
    expect(path[2].achieved).toBe(true);
    expect(path[3].achieved).toBe(true);
    expect(path[4].achieved).toBe(false);
  });
});

describe('ProgressiveAutonomyManager — stats', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('returns zeros for empty manager', () => {
    const stats = manager.getStats();
    expect(stats.totalAgents).toBe(0);
    expect(stats.avgLevel).toBe(0);
    expect(stats.totalRuns).toBe(0);
  });

  it('computes correct aggregate stats', () => {
    for (let i = 0; i < 30; i++) manager.recordRun('agent-a', true);
    manager.checkPromotion('agent-a'); // now L2
    manager.recordRun('agent-b', true);

    const stats = manager.getStats();
    expect(stats.totalAgents).toBe(2);
    expect(stats.totalRuns).toBe(31);
    expect(stats.avgLevel).toBeGreaterThanOrEqual(1.5);
  });
});

describe('ProgressiveAutonomyManager — export/import', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('round-trips data through JSON', () => {
    for (let i = 0; i < 25; i++) manager.recordRun('agent-a', true);
    manager.checkPromotion('agent-a');
    manager.recordRun('agent-b', true);

    const exported = manager.exportData();
    const manager2 = new ProgressiveAutonomyManager();
    manager2.importData(exported);

    expect(manager2.getLevel('agent-a')).toBe(2);
    expect(manager2.getRecord('agent-a').successfulRuns).toBe(25);
    expect(manager2.getLevel('agent-b')).toBe(1);
    expect(manager2.getRecord('agent-b').totalRuns).toBe(1);
  });

  it('throws on invalid import data', () => {
    const manager2 = new ProgressiveAutonomyManager();
    expect(() => manager2.importData('not-json')).toThrow('Invalid autonomy data format');
  });
});

describe('ProgressiveAutonomyManager — nextPromotionAt', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('reports remaining runs to next promotion', () => {
    for (let i = 0; i < 10; i++) manager.recordRun('agent-a', true);
    const check = manager.requiresApproval('agent-a', 'low');
    expect(check.nextPromotionAt).toBe(15);
  });

  it('returns null at max level', () => {
    manager.forceLevel('agent-a', 5);
    const check = manager.requiresApproval('agent-a', 'low');
    expect(check.nextPromotionAt).toBeNull();
  });
});

describe('ProgressiveAutonomyManager — edge cases', () => {
  let manager: ProgressiveAutonomyManager;

  beforeEach(() => {
    manager = new ProgressiveAutonomyManager();
  });

  it('handles multiple agents independently', () => {
    for (let i = 0; i < 30; i++) manager.recordRun('agent-a', true);
    for (let i = 0; i < 5; i++) manager.recordRun('agent-b', true);
    manager.checkPromotion('agent-a');
    expect(manager.getLevel('agent-a')).toBe(2);
    expect(manager.getLevel('agent-b')).toBe(1);
  });

  it('getAllRecords returns all records', () => {
    manager.getRecord('agent-a');
    manager.getRecord('agent-b');
    manager.getRecord('agent-c');
    expect(manager.getAllRecords()).toHaveLength(3);
  });

  it('handles unknown risk level string gracefully', () => {
    const check = manager.requiresApproval('agent-a', 'unknown' as any);
    expect(check.requiresApproval).toBe(true);
  });
});
