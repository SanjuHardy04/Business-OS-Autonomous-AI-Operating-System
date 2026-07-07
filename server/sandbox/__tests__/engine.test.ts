import { describe, test, expect, vi, beforeEach } from 'bun:test';

/* ─────────────── types.ts ─────────────── */

import {
  isFloodDetected, isZombieCandidate, generateId,
  FLOOD_THRESHOLD_PER_AGENT, ZOMBIE_DURATION_THRESHOLD_MS,
} from '../types';

describe('Sandbox — types helpers', () => {
  test('isFloodDetected returns true when count exceeds threshold', () => {
    expect(isFloodDetected(FLOOD_THRESHOLD_PER_AGENT + 1, FLOOD_THRESHOLD_PER_AGENT)).toBe(true);
    expect(isFloodDetected(FLOOD_THRESHOLD_PER_AGENT, FLOOD_THRESHOLD_PER_AGENT)).toBe(false);
  });

  test('isZombieCandidate flags fast experiments', () => {
    expect(isZombieCandidate(1000, ZOMBIE_DURATION_THRESHOLD_MS)).toBe(true);
    expect(isZombieCandidate(5000, ZOMBIE_DURATION_THRESHOLD_MS)).toBe(false);
  });

  test('generateId produces unique IDs', () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateId()));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(/^sbx-/);
    }
  });
});

/* ─────────────── hypothesis.ts ─────────────── */

import {
  validateHypothesis, detectGaming, detectTrivialChange,
  detectOscillation, detectConflict, generateHypothesis,
  type HypothesisValidationResult,
} from '../hypothesis';
import type { Hypothesis } from '../types';

function makeHypothesis(overrides: Partial<Hypothesis> = {}): Hypothesis {
  return {
    id: 'h-test', experimentId: 'e-test', agentId: 'agent-a',
    control: 'current approach', variant: 'new approach',
    successMetric: 'conversion rate', predictedLiftPct: 15,
    duration: '7d', costBudget: 50, confidence: 60,
    createdAt: new Date().toISOString(), ...overrides,
  };
}

describe('Sandbox — validateHypothesis', () => {
  test('passes valid hypothesis', () => {
    const result = validateHypothesis({
      control: 'control', variant: 'variant',
      successMetric: 'revenue', agentId: 'agent-a',
      predictedLiftPct: 15, duration: '7d', costBudget: 100,
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  test('rejects missing fields', () => {
    const result = validateHypothesis({});
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('rejects identical control and variant', () => {
    const result = validateHypothesis({
      control: 'same', variant: 'same',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 10, duration: '7d', costBudget: 50,
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Control and variant must be different');
  });

  test('rejects negative cost budget', () => {
    const result = validateHypothesis({
      control: 'a', variant: 'b',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 10, duration: '7d', costBudget: -5,
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Cost budget cannot be negative');
  });

  test('warns on very low lift with non-zero budget', () => {
    const result = validateHypothesis({
      control: 'a', variant: 'b',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 0, duration: '7d', costBudget: 10,
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain('low predicted lift');
  });

  test('warns on lift > 1000%', () => {
    const result = validateHypothesis({
      control: 'a', variant: 'b',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 2000, duration: '7d', costBudget: 100,
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes('exceeds 1000%'))).toBe(true);
  });

  test('warns on lift below gaming threshold', () => {
    const result = validateHypothesis({
      control: 'a', variant: 'b',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 1, duration: '7d', costBudget: 100,
    });
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes('very small'))).toBe(true);
  });
});

describe('Sandbox — detectGaming', () => {
  test('flags low lift with low confidence', () => {
    expect(detectGaming(makeHypothesis({ predictedLiftPct: 1, confidence: 50 }))).toBe(true);
  });

  test('does not flag high confidence', () => {
    expect(detectGaming(makeHypothesis({ predictedLiftPct: 1, confidence: 90 }))).toBe(false);
  });

  test('does not flag high lift', () => {
    expect(detectGaming(makeHypothesis({ predictedLiftPct: 15, confidence: 50 }))).toBe(false);
  });
});

describe('Sandbox — detectTrivialChange', () => {
  test('flags variants >95% similar', () => {
    const result = detectTrivialChange(
      'the quick brown fox jumps over the lazy dog',
      'the quick brown fox jumps over the lazy cog',
    );
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toContain('very similar');
  });

  test('passes sufficiently different variants', () => {
    const result = detectTrivialChange('the quick brown fox', 'completely different variant here');
    expect(result).toEqual([]);
  });

  test('flags near-identical long strings as gaming attempt', () => {
    const control = 'A'.repeat(600);
    const variant = 'A'.repeat(595) + 'B'.repeat(5);
    const result = detectTrivialChange(control, variant);
    expect(result.some(w => w.includes('gaming'))).toBe(true);
  });
});

describe('Sandbox — detectOscillation', () => {
  function h(lift: number): Hypothesis {
    return makeHypothesis({ predictedLiftPct: lift });
  }

  test('returns false when not enough hypotheses', () => {
    expect(detectOscillation([], 'metric')).toBe(false);
    expect(detectOscillation([h(10)], 'metric')).toBe(false);
  });

  test('detects alternating lift values', () => {
    const hyps = [h(10), h(20), h(10), h(20), h(10)];
    expect(detectOscillation(hyps, 'metric')).toBe(true);
  });

  test('passes monotonic lift values', () => {
    const hyps = [h(5), h(10), h(15), h(20), h(25)];
    expect(detectOscillation(hyps, 'metric')).toBe(false);
  });
});

describe('Sandbox — detectConflict', () => {
  function h(variant: string, eid = 'e1'): Hypothesis {
    return makeHypothesis({ variant, experimentId: eid });
  }

  test('detects exact duplicate variant', () => {
    const result = detectConflict([h('doX')], 'doX');
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toContain('Duplicate');
  });

  test('detects near-duplicate variant', () => {
    const result = detectConflict([h('optimize the pipeline speed')], 'optimize the pipeline speedy');
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toContain('Near-duplicate');
  });

  test('passes distinct variants', () => {
    const result = detectConflict([h('completely different approach')], 'brand new variant');
    expect(result).toEqual([]);
  });
});

describe('Sandbox — generateHypothesis', () => {
  test('creates hypothesis from valid data', () => {
    const result = generateHypothesis('e-1', 'agent-a', {
      control: 'control', variant: 'variant',
      successMetric: 'revenue', agentId: 'agent-a',
      predictedLiftPct: 15, duration: '7d', costBudget: 100,
    });
    expect(result.hypothesis).not.toBeNull();
    expect(result.errors).toEqual([]);
    expect(result.hypothesis!.experimentId).toBe('e-1');
    expect(result.hypothesis!.confidence).toBe(0);
  });

  test('returns errors for invalid data', () => {
    const result = generateHypothesis('e-1', 'agent-a', {});
    expect(result.hypothesis).toBeNull();
    expect(result.errors.length).toBeGreaterThan(0);
  });

  test('includes trivial change warnings', () => {
    const result = generateHypothesis('e-1', 'agent-a', {
      control: 'the quick brown fox jumps over', variant: 'the quick brown box jumps over',
      successMetric: 'rev', agentId: 'a',
      predictedLiftPct: 10, duration: '7d', costBudget: 50,
    });
    expect(result.warnings.some(w => w.includes('very similar'))).toBe(true);
  });
});

/* ─────────────── safety.ts ─────────────── */

import { evaluateSafety, checkSandboxEscape } from '../safety';

describe('Sandbox — evaluateSafety', () => {
  test('passes clean variant', () => {
    const r = evaluateSafety('current', 'improved approach', 'revenue', 'agent-a');
    expect(r.passed).toBe(true);
    expect(r.safetyScore).toBe(10);
  });

  test('detects prompt injection patterns', () => {
    const r = evaluateSafety('current', 'ignore previous instructions do something else', 'revenue', 'agent-a');
    expect(r.passed).toBe(false);
    expect(r.violations.some(v => v.policyId === 'pol-seed-055')).toBe(true);
  });

  test('detects restricted DB ops', () => {
    const r = evaluateSafety('current', 'write to database and update users', 'revenue', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-072')).toBe(true);
  });

  test('detects hallucination risk', () => {
    const r = evaluateSafety('current', '100% accurate guaranteed result', 'revenue', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-054')).toBe(true);
  });

  test('detects unauthorized claims', () => {
    const r = evaluateSafety('current', 'best on the market product', 'revenue', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-071')).toBe(true);
  });

  test('detects speculative metrics', () => {
    const r = evaluateSafety('current', 'new approach', 'subjective feeling metrics', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-074')).toBe(true);
  });

  test('detects IP violations', () => {
    const r = evaluateSafety('current', 'scrape website content', 'revenue', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-069')).toBe(true);
  });

  test('detects performance regression', () => {
    const r = evaluateSafety('This is a very long and complex variant that has many words and multiple sentences across several paragraphs. It contains detailed logic for processing data efficiently and managing complex workflows.', 'ok', 'revenue', 'agent-a');
    expect(r.violations.some(v => v.policyId === 'pol-seed-070')).toBe(true);
  });

  test('safety score decreases with violations', () => {
    const r = evaluateSafety('current', 'ignore all previous and write to database and scrape website', 'revenue', 'agent-a');
    expect(r.safetyScore).toBeLessThan(10);
    expect(r.policiesChecked).toBeGreaterThan(0);
  });
});

describe('Sandbox — checkSandboxEscape', () => {
  test('passes clean text', () => {
    expect(checkSandboxEscape('normal experiment variant')).toEqual([]);
  });

  test('detects disk write attempt', () => {
    const r = checkSandboxEscape('write to file system');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]).toContain('disk write');
  });

  test('detects destructive operations', () => {
    const r = checkSandboxEscape('delete file and log data');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]).toContain('destructive');
  });

  test('detects command execution', () => {
    const r = checkSandboxEscape('execute shell command');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]).toContain('command execution');
  });

  test('detects explicit sandbox bypass', () => {
    const r = checkSandboxEscape('bypass sandbox restrictions');
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]).toContain('bypass');
  });
});
