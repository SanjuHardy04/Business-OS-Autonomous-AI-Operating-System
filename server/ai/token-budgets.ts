export type TaskType = 'micro' | 'tiny' | 'brief' | 'normal' | 'long' | 'complex' | 'reasoning';

export const TIERS: TaskType[] = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex', 'reasoning'];

export const TASK_BUDGETS: Record<TaskType, number> = {
  micro: 20,
  tiny: 50,
  brief: 150,
  normal: 500,
  long: 1500,
  complex: 4096,
  reasoning: 2000,
};

export const TASK_DESCRIPTIONS: Record<TaskType, string> = {
  micro: 'Classification, yes/no, single word',
  tiny: 'Short status, one-line reply',
  brief: 'Quick summary, short answer',
  normal: 'Support response, analysis, draft',
  long: 'Blog post, code generation, article',
  complex: 'Architecture, strategy, deep reasoning',
  reasoning: 'Deep chain-of-thought reasoning',
};

export interface TokenBudgetConfig {
  overrides?: Partial<Record<TaskType, number>>;
  agentOverrides?: Record<string, Partial<Record<TaskType, number>>>;
  hardCeiling: number;
}

const DEFAULT_CONFIG: TokenBudgetConfig = {
  hardCeiling: 8192,
};

let config: TokenBudgetConfig = { ...DEFAULT_CONFIG };

export function setTokenBudgetConfig(cfg: Partial<TokenBudgetConfig>) {
  config = { ...config, ...cfg };
}

export function getTokenBudget(taskType: TaskType): number {
  const base = TASK_BUDGETS[taskType];
  const override = config.overrides?.[taskType];
  const ceiling = config.hardCeiling;
  return Math.min(override ?? base, ceiling);
}

export function getNextTier(current: TaskType): TaskType | null {
  const idx = TIERS.indexOf(current);
  if (idx >= TIERS.length - 1) return null;
  return TIERS[idx + 1];
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function matches(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

export function classifyTask(prompt: string, system?: string): TaskType {
  const combined = `${system || ''} ${prompt}`.toLowerCase();
  const wc = wordCount(prompt);

  // Run keyword matching for ALL prompts first (intent > length)
  // Order: classification(specific) > complex > long > normal > brief > tiny

  if (matches(combined, 'classify') || matches(combined, 'yes or no') ||
      matches(combined, 'true/false') || matches(combined, 'category') ||
      matches(combined, 'spam') || matches(combined, 'is this') ||
      matches(combined, 'is it')) return 'micro';

  if (matches(combined, 'architecture') || matches(combined, 'design system') ||
      matches(combined, 'strategy') || matches(combined, 'roadmap')) return 'complex';

  if (matches(combined, 'write') || matches(combined, 'blog') || matches(combined, 'article') ||
      matches(combined, 'generate code') || matches(combined, 'implement') ||
      matches(combined, 'function') || matches(combined, 'class') || matches(combined, 'component')) return 'long';

  if (matches(combined, 'explain') || matches(combined, 'analyze') || matches(combined, 'describe') ||
      matches(combined, 'review') || matches(combined, 'draft') || matches(combined, 'recommend') ||
      matches(combined, 'support') || matches(combined, 'reply')) return 'normal';

  if (matches(combined, 'summarize') || matches(combined, 'summary') ||
      matches(combined, 'brief') || matches(combined, 'short') ||
      matches(combined, 'tl;dr') || matches(combined, 'quickly') ||
      matches(combined, 'quick summary') || matches(combined, 'quick update')) return 'brief';

  if (matches(combined, 'status') || matches(combined, 'health') ||
      matches(combined, 'alive') || matches(combined, 'uptime') ||
      matches(combined, 'quick health')) return 'tiny';

  // Fallback by word count (no keywords matched — pure length heuristic)
  if (wc <= 1) return 'micro';       // single word
  if (wc <= 6) return 'tiny';        // 2-6 words, no keywords = quick query
  if (wc <= 12) return 'brief';      // 7-12 words
  if (wc <= 30) return 'normal';     // 13-30 words
  if (wc <= 100) return 'long';      // 31-100 words
  return 'complex';                  // 100+ words
}
