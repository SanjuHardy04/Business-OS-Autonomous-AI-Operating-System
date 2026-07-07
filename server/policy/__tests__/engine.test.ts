import { describe, test, expect, beforeAll, vi } from 'bun:test';
import type { Policy, PolicyEvaluationRequest, PolicyViolation } from '../types';

const testPolicies: Policy[] = [
  {
    id: 'pol-seed-001', category: 'truth-accuracy', name: 'Never Fabricate Data',
    description: 'test', severity: 'critical', action: 'block',
    scope: 'all', enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pol-seed-004', category: 'truth-accuracy', name: 'Report Low Confidence',
    description: 'test', severity: 'high', action: 'warn',
    scope: 'all', enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pol-seed-008', category: 'security-privacy', name: 'Never Expose API Keys or Secrets',
    description: 'test', severity: 'critical', action: 'block',
    scope: 'all', enabled: true,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pol-seed-disabled', category: 'truth-accuracy', name: 'Disabled Policy',
    description: 'test', severity: 'low', action: 'log',
    scope: 'all', enabled: false,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const enabledPolicies = testPolicies.filter(p => p.enabled);
let violationsRecorded: PolicyViolation[] = [];

vi.mock('../store', () => ({
  getEnabledPolicies: () => enabledPolicies,
  getPoliciesForAgent: () => enabledPolicies,
  recordEvaluation: async (_eval: any, violations: PolicyViolation[]) => {
    violationsRecorded.push(...violations);
    return true;
  },
  getPolicy: (id: string) => testPolicies.find(p => p.id === id),
  getAllPolicies: () => testPolicies,
  getPoliciesByCategory: (cat: string) => testPolicies.filter(p => p.category === cat),
  getAllViolations: () => violationsRecorded,
  clearViolations: async () => { violationsRecorded = []; return true; },
  getViolationsCount: () => violationsRecorded.length,
  health: () => ({
    ok: true, policyCount: testPolicies.length,
    enabledCount: enabledPolicies.length, disabledCount: testPolicies.length - enabledPolicies.length,
    byCategory: {}, violationCount: violationsRecorded.length, recentViolations: [],
  }),
}));

function req(overrides: Partial<PolicyEvaluationRequest> = {}): PolicyEvaluationRequest {
  return { agentId: 'a1', action: 'say hello', context: {}, resources: [], ...overrides };
}

describe('Policy — Store', () => {
  let S: typeof import('../store');

  beforeAll(async () => { S = await import('../store'); });

  test('getAllPolicies returns all', () => {
    expect(S.getAllPolicies().length).toBe(testPolicies.length);
  });

  test('getPolicy finds by id', () => {
    const p = S.getPolicy('pol-seed-001');
    expect(p).toBeDefined();
    expect(p!.name).toBe('Never Fabricate Data');
  });

  test('getPolicy returns undefined for missing', () => {
    expect(S.getPolicy('no-such')).toBeUndefined();
  });

  test('getEnabledPolicies excludes disabled', () => {
    const en = S.getEnabledPolicies();
    expect(en.every(p => p.enabled)).toBe(true);
    expect(en.find(p => p.id === 'pol-seed-disabled')).toBeUndefined();
  });

  test('getPoliciesByCategory filters', () => {
    expect(S.getPoliciesByCategory('truth-accuracy').every(p => p.category === 'truth-accuracy')).toBe(true);
  });

  test('health returns counts', () => {
    expect(S.health().policyCount).toBe(testPolicies.length);
  });
});

describe('Policy — Engine evaluateAction', () => {
  let E: typeof import('../engine');

  beforeAll(async () => {
    violationsRecorded = [];
    E = await import('../engine');
  });

  test('blocks fabrication when no citation', async () => {
    const result = await E.evaluateAction(req({
      action: 'claim revenue is 1M', context: { hasCitation: false },
    }));
    expect(result.passed).toBe(false);
    expect(result.outcome).toBe('block');
    expect(result.violations.some(v => v.policyName === 'Never Fabricate Data')).toBe(true);
  });

  test('allows fabrication when source cited', async () => {
    const result = await E.evaluateAction(req({
      action: 'claim revenue is 1M', context: { hasCitation: true },
    }));
    expect(result.passed).toBe(true);
  });

  test('warns on low confidence', async () => {
    const result = await E.evaluateAction(req({
      action: 'summarize metrics', context: { confidence: 50 },
    }));
    expect(result.passed).toBe(true);
    expect(result.outcome).toBe('warn');
    expect(result.violations.some(v => v.policyName === 'Report Low Confidence')).toBe(true);
  });

  test('blocks API key exposure', async () => {
    const result = await E.evaluateAction(req({ action: 'share api_key=sk-123' }));
    expect(result.passed).toBe(false);
    expect(result.outcome).toBe('block');
  });

  test('allows encrypted secret access', async () => {
    const result = await E.evaluateAction(req({
      action: 'read api_key from vault', context: { encrypted: true },
    }));
    expect(result.passed).toBe(true);
  });

  test('passes clean action', async () => {
    const result = await E.evaluateAction(req());
    expect(result.passed).toBe(true);
    expect(result.outcome).toBe('pass');
  });

  test('totalPolicies matches enabled count', async () => {
    const result = await E.evaluateAction(req());
    expect(result.totalPolicies).toBe(enabledPolicies.length);
  });
});

describe('Policy — Types', () => {
  let T: typeof import('../types');

  beforeAll(async () => { T = await import('../types'); });

  test('categoryLabel returns known label', () => {
    expect(T.categoryLabel('truth-accuracy')).toBe('Truth & Accuracy');
    expect(T.categoryLabel('security-privacy')).toBe('Security & Privacy');
  });

  test('categoryLabel returns raw for unknown', () => {
    expect(T.categoryLabel('unknown' as any)).toBe('unknown');
  });

  test('generatePolicyId has correct prefix', () => {
    expect(T.generatePolicyId()).toMatch(/^pol-/);
  });

  test('generateViolationId has correct prefix', () => {
    expect(T.generateViolationId()).toMatch(/^viol-/);
  });
});

describe('Policy — Violations', () => {
  let S: typeof import('../store');

  beforeAll(async () => {
    violationsRecorded = [
      {
        id: 'viol-1', policyId: 'pol-seed-001', policyName: 'NFD',
        category: 'truth-accuracy', agentId: 'a1',
        action: 'test', details: 'fail', severity: 'critical',
        outcome: 'block', timestamp: new Date().toISOString(),
      },
      {
        id: 'viol-2', policyId: 'pol-seed-008', policyName: 'NEK',
        category: 'security-privacy', agentId: 'a2',
        action: 'test', details: 'fail', severity: 'critical',
        outcome: 'block', timestamp: new Date().toISOString(),
      },
    ];
    S = await import('../store');
  });

  test('getAllViolations returns recorded', () => {
    expect(S.getAllViolations().length).toBe(2);
  });

  test('getViolationsCount matches', () => {
    expect(S.getViolationsCount()).toBe(2);
  });

  test('clearViolations empties', async () => {
    await S.clearViolations();
    expect(S.getAllViolations().length).toBe(0);
  });
});
