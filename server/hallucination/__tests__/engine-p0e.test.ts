import { describe, test, expect } from 'bun:test';
import type { FeedbackEntry } from '../types';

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
  test('approve_blocked is a TRUE positive, NOT a false positive', () => {
    const { classifyFeedback } = require('../engine');
    const r = classifyFeedback([mk('block', 'approve_blocked')]);
    expect(r.truePositives.length).toBe(1);
    expect(r.falsePositives.length).toBe(0);
  });

  test('override_threshold (system blocked, founder overrode) is a false positive', () => {
    const { classifyFeedback } = require('../engine');
    const r = classifyFeedback([mk('block', 'override_threshold')]);
    expect(r.falsePositives.length).toBe(1);
    expect(r.truePositives.length).toBe(0);
  });

  test('reject_passed (system passed, founder rejected) is a false negative', () => {
    const { classifyFeedback } = require('../engine');
    const r = classifyFeedback([mk('pass', 'reject_passed')]);
    expect(r.falseNegatives.length).toBe(1);
  });

  test('mixed feedback classifies every bucket correctly', () => {
    const { classifyFeedback } = require('../engine');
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
