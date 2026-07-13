import type { CheckResult, QARule, GateAction } from './types';
import { getConfig } from './config';
import { computeScore } from './scorer';

export interface GateInput {
  messageId: string;
  content: string;
  agentId: string;
  department?: string;
  checks: CheckResult[];
  rules?: QARule[];
  timestamp: string;
}

export interface GateResult {
  action: GateAction;
  score: number;
  rewrittenOutput?: string;
  deferred: boolean;
  pendingDeepScan: boolean;
}

function simpleRewrite(content: string, checks: CheckResult[]): string {
  let result = content;
  for (const check of checks) {
    if (check.score >= 0.8) continue;
    if (check.suggestions.length === 0) continue;
    if (check.checkType === 'spelling') {
      const corrections: Record<string, string> = {
        'alot': 'a lot', 'cant': "can't", 'wont': "won't", 'dont': "don't",
        'didnt': "didn't", 'doesnt': "doesn't", 'wouldnt': "wouldn't",
        'shouldnt': "shouldn't", 'couldnt': "couldn't", 'isnt': "isn't",
        'arent': "aren't", 'thats': "that's", 'recieve': 'receive',
        'achive': 'achieve', 'seperate': 'separate', 'occured': 'occurred',
        'occuring': 'occurring', 'definately': 'definitely',
        'accomodate': 'accommodate', 'calender': 'calendar',
        'tommorow': 'tomorrow', 'truely': 'truly', 'untill': 'until',
        'usefull': 'useful', 'thankfull': 'thankful',
        'becomming': 'becoming', 'beggining': 'beginning',
      };
      for (const [wrong, right] of Object.entries(corrections)) {
        const regex = new RegExp('\\b' + wrong + '\\b', 'gi');
        result = result.replace(regex, right);
      }
    }
    if (check.checkType === 'tone') {
      result = result
        .replace(/!{2,}/g, '!')
        .replace(/\b[A-Z]{4,}\b/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    }
  }
  return result;
}

export function applyGate(input: GateInput): GateResult {
  const config = getConfig();
  const score = computeScore(input.checks, input.department, input.rules);

  const lowestCheck = input.checks
    .filter(c => c.ran)
    .sort((a, b) => a.score - b.score)[0];

  if (lowestCheck && lowestCheck.score < 0.1 && lowestCheck.checkType === 'safety') {
    return {
      action: 'quarantined',
      score,
      deferred: false,
      pendingDeepScan: false,
    };
  }

  if (score >= config.passThreshold) {
    return {
      action: 'approved',
      score,
      deferred: false,
      pendingDeepScan: score >= 0.98,
    };
  }

  if (score >= config.rewriteThreshold) {
    const rewritten = simpleRewrite(input.content, input.checks);
    return {
      action: 'rewritten',
      score,
      rewrittenOutput: rewritten,
      deferred: false,
      pendingDeepScan: false,
    };
  }

  if (score >= config.blockThreshold) {
    return {
      action: 'blocked',
      score,
      deferred: false,
      pendingDeepScan: false,
    };
  }

  return {
    action: 'quarantined',
    score,
    deferred: false,
    pendingDeepScan: false,
  };
}
