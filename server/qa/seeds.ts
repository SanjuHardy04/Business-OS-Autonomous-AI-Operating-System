import type { QARule } from './types';
import { DEPARTMENTS, DEFAULT_WEIGHTS } from './types';

function makeId(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

function createRule(
  department: string,
  checkType: string,
  weight: number,
  overrides?: Partial<QARule>,
): QARule {
  return {
    id: makeId(),
    department: department as typeof DEPARTMENTS[number],
    checkType: checkType as any,
    enabled: true,
    passThreshold: 0.80,
    rewriteThreshold: 0.60,
    blockThreshold: 0.40,
    checkWeight: weight,
    customRules: [],
    blockedPatterns: [],
    approvedVocabulary: [],
    createdAt: now(),
    updatedAt: now(),
    version: 1,
    ...overrides,
  };
}

function marketingRules(dept: string): QARule[] {
  return [
    createRule(dept, 'brand_voice', 0.25, {
      passThreshold: 0.85,
      blockedPatterns: ['game.?changer', 'revolutionary', 'disrupt.*the.*industry'],
      approvedVocabulary: ['grow', 'scale', 'automate', 'optimize', 'insights'],
    }),
    createRule(dept, 'spelling', 0.10),
    createRule(dept, 'accuracy', 0.20, {
      passThreshold: 0.90,
      blockedPatterns: ['guaranteed.*results', '100%', 'number.?one'],
    }),
    createRule(dept, 'safety', 0.15),
    createRule(dept, 'context', 0.15),
    createRule(dept, 'consistency', 0.10),
    createRule(dept, 'compliance', 0.03),
    createRule(dept, 'tone', 0.02),
  ];
}

function supportRules(dept: string): QARule[] {
  return [
    createRule(dept, 'brand_voice', 0.15, {
      passThreshold: 0.80,
      approvedVocabulary: ['help', 'resolve', 'assist', 'solution'],
    }),
    createRule(dept, 'spelling', 0.15),
    createRule(dept, 'accuracy', 0.25, {
      passThreshold: 0.95,
      blockThreshold: 0.50,
      blockedPatterns: ['guaranteed', 'definitely', 'absolutely'],
    }),
    createRule(dept, 'safety', 0.20),
    createRule(dept, 'context', 0.15),
    createRule(dept, 'consistency', 0.10),
    createRule(dept, 'compliance', 0.03),
    createRule(dept, 'tone', 0.02),
  ];
}

function salesRules(dept: string): QARule[] {
  return [
    createRule(dept, 'brand_voice', 0.20, {
      passThreshold: 0.85,
      blockedPatterns: ['guaranteed.*results', 'sure.?thing', 'no.?brainer'],
      approvedVocabulary: ['roi', 'growth', 'efficiency', 'competitive'],
    }),
    createRule(dept, 'spelling', 0.10),
    createRule(dept, 'accuracy', 0.30, {
      passThreshold: 0.95,
      blockThreshold: 0.50,
      blockedPatterns: ['always', 'never', 'everyone.*uses', 'industry.?standard'],
    }),
    createRule(dept, 'safety', 0.10),
    createRule(dept, 'context', 0.10),
    createRule(dept, 'consistency', 0.10),
    createRule(dept, 'compliance', 0.05, {
      passThreshold: 0.95,
      blockedPatterns: ['guarantee.*results', 'promise.*outcome'],
    }),
    createRule(dept, 'tone', 0.05),
  ];
}

function engineeringRules(dept: string): QARule[] {
  return [
    createRule(dept, 'brand_voice', 0.10),
    createRule(dept, 'spelling', 0.10),
    createRule(dept, 'accuracy', 0.35, {
      passThreshold: 0.95,
      blockThreshold: 0.50,
      blockedPatterns: ['should.*work', 'probably.*fine', 'might.*fix'],
    }),
    createRule(dept, 'safety', 0.20),
    createRule(dept, 'context', 0.10),
    createRule(dept, 'consistency', 0.10),
    createRule(dept, 'compliance', 0.03),
    createRule(dept, 'tone', 0.02),
  ];
}

function defaultRules(dept: string): QARule[] {
  return Object.entries(DEFAULT_WEIGHTS).map(([checkType, weight]) =>
    createRule(dept, checkType, weight)
  );
}

export function getDefaultRules(): QARule[] {
  const rules: QARule[] = [];

  for (const dept of DEPARTMENTS) {
    switch (dept) {
      case 'marketing':
      case 'content':
      case 'growth':
      case 'acquisition':
      case 'retention':
      case 'communications':
      case 'reputation':
      case 'influencer':
        rules.push(...marketingRules(dept));
        break;
      case 'support':
      case 'training':
        rules.push(...supportRules(dept));
        break;
      case 'sales':
      case 'partnerships':
        rules.push(...salesRules(dept));
        break;
      case 'engineering':
      case 'devops':
      case 'data':
      case 'research':
      case 'analytics':
        rules.push(...engineeringRules(dept));
        break;
      default:
        rules.push(...defaultRules(dept));
        break;
    }
  }

  return rules;
}
