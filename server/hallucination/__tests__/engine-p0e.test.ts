import { describe, test, expect, beforeAll } from 'bun:test';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync, mkdirSync } from 'fs';
import type { FeedbackEntry } from '../types';

const TEST_DIR = join(homedir(), '.business-os-test-hallucination-p0e');

function mk(systemAction: string, founderAction: string): FeedbackEntry {
  return {
    id: Math.random().toString(36).slice(2),
    resultId: 'r-' + Math.random().toString(36).slice(2),
    systemAction: systemAction as FeedbackEntry['systemAction'],
    founderAction: founderAction as FeedbackEntry['founderAction'],
    founderNote: '',
    timestamp: new Date().toISOString(),
    applied: false,
  };
}

describe('P0-E#4 — Hallucination classifyFeedback (false positive = true positive bug)', () => {
  let classifyFeedback: any;

  beforeAll(async () => {
    const { setDataDirOverride } = await import('../../config');
    setDataDirOverride(TEST_DIR);
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
    const mod = await import('../engine');
    classifyFeedback = mod.classifyFeedback;
  });

  test('approve_blocked is a TRUE positive, NOT a false positive', () => {
    const r = classifyFeedback([mk('block', 'approve_blocked')]);
    expect(r.truePositives.length).toBe(1);
    expect(r.falsePositives.length).toBe(0);
  });

  test('override_threshold (system blocked, founder overrode) is a false positive', () => {
    const r = classifyFeedback([mk('block', 'override_threshold')]);
    expect(r.falsePositives.length).toBe(1);
    expect(r.truePositives.length).toBe(0);
  });

  test('reject_passed (system passed, founder rejected) is a false negative', () => {
    const r = classifyFeedback([mk('pass', 'reject_passed')]);
    expect(r.falseNegatives.length).toBe(1);
  });

  test('mixed feedback classifies every bucket correctly', () => {
    const feedback = [
      mk('block', 'approve_blocked'),
      mk('block', 'approve_blocked'),
      mk('block', 'override_threshold'),
      mk('pass', 'reject_passed'),
      mk('pass', 'approve_blocked'),
    ];
    const r = classifyFeedback(feedback);
    expect(r.truePositives.length).toBe(2);
    expect(r.falsePositives.length).toBe(1);
    expect(r.falseNegatives.length).toBe(1);
  });
});
