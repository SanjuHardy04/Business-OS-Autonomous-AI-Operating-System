import type { GenotypeConfig, MutationOperator, MutationResult } from './evolution-types';

const CANDIDATE_MODELS = [
  'gpt-4o', 'gpt-4o-mini', 'claude-3-5-sonnet', 'claude-3-haiku',
  'gemini-1.5-pro', 'gemini-1.5-flash', 'gpt-4-turbo', 'claude-opus-4',
];

const CANDIDATE_PERSONALITIES = [
  'pp-default', 'pp-analytical', 'pp-creative', 'pp-concise',
  'pp-detailed', 'pp-educator', 'pp-debater', 'pp-mediator',
];

const CANDIDATE_TOOLS_POOL = [
  'search', 'code', 'read', 'write', 'analyze',
  'calculate', 'translate', 'summarize', 'plan', 'review',
];

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickRandomN<T>(arr: readonly T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.max(1, n));
}

export function mutateModel(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const current = config.model;
  const candidates = CANDIDATE_MODELS.filter(m => m !== current);
  if (candidates.length === 0) return { config, description: 'no model alternatives' };
  const newModel = pickRandom(candidates);
  return {
    config: { ...config, model: newModel },
    description: `model: ${current} → ${newModel}`,
  };
}

export function mutateSystemPrompt(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const operations = ['append', 'prepend', 'replace'] as const;
  const op = pickRandom(operations);
  const promptAdditions = [
    'Respond in a concise and direct manner.',
    'Think step by step before answering.',
    'Prioritize accuracy over speed.',
    'Use examples to illustrate your points.',
    'Consider edge cases in your response.',
    'Structure responses with clear sections.',
    'Ask clarifying questions when requirements are ambiguous.',
    'Provide quantitative evidence when possible.',
  ];
  const snippet = pickRandom(promptAdditions);
  const current = config.systemPrompt ?? '';
  let newPrompt: string;
  let description: string;

  switch (op) {
    case 'append':
      newPrompt = current ? `${current}\n${snippet}` : snippet;
      description = current ? `systemPrompt: appended "${snippet.slice(0, 30)}..."` : 'systemPrompt: set initial prompt';
      break;
    case 'prepend':
      newPrompt = current ? `${snippet}\n${current}` : snippet;
      description = current ? `systemPrompt: prepended "${snippet.slice(0, 30)}..."` : 'systemPrompt: set initial prompt';
      break;
    case 'replace':
      newPrompt = current ? snippet : snippet;
      description = current ? 'systemPrompt: replaced entirely' : 'systemPrompt: set initial prompt';
      break;
  }

  return { config: { ...config, systemPrompt: newPrompt }, description };
}

export function mutatePersonality(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const current = config.personalityProfileId;
  const candidates = CANDIDATE_PERSONALITIES.filter(p => p !== current);
  if (candidates.length === 0) return { config, description: 'no personality alternatives' };
  const newPersonality = pickRandom(candidates);
  return {
    config: { ...config, personalityProfileId: newPersonality },
    description: `personality: ${current ?? 'none'} → ${newPersonality}`,
  };
}

export function mutateTools(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const ops: ('add' | 'remove' | 'swap')[] = ['add', 'remove', 'swap'];
  const op = pickRandom(ops);
  const current = config.toolNames ?? [];
  let newTools: string[];
  let description: string;

  switch (op) {
    case 'add': {
      const available = CANDIDATE_TOOLS_POOL.filter(t => !current.includes(t));
      if (available.length === 0) {
        return { config, description: 'no tools to add' };
      }
      const tool = pickRandom(available);
      newTools = [...current, tool];
      description = `tools: added "${tool}"`;
      break;
    }
    case 'remove': {
      if (current.length <= 1) {
        const available = CANDIDATE_TOOLS_POOL.filter(t => !current.includes(t));
        if (available.length === 0) return { config, description: 'cannot remove only tool' };
        const tool = pickRandom(available);
        newTools = [...current, tool];
        description = `tools: swapped "${current[0]}" → "${tool}"`;
      } else {
        const removed = pickRandom(current);
        newTools = current.filter(t => t !== removed);
        description = `tools: removed "${removed}"`;
      }
      break;
    }
    case 'swap': {
      if (current.length === 0) {
        const tool = pickRandom(CANDIDATE_TOOLS_POOL);
        newTools = [tool];
        description = `tools: added "${tool}"`;
      } else {
        const toRemove = pickRandom(current);
        const available = CANDIDATE_TOOLS_POOL.filter(t => !current.includes(t));
        if (available.length === 0) return { config, description: 'no tools to swap with' };
        const toAdd = pickRandom(available);
        newTools = current.map(t => t === toRemove ? toAdd : t);
        description = `tools: "${toRemove}" → "${toAdd}"`;
      }
      break;
    }
  }

  return { config: { ...config, toolNames: newTools }, description };
}

export function mutateAutonomy(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const ops: ('up' | 'down')[] = ['up', 'down'];
  const op = pickRandom(ops);
  let newLevel: 1 | 2 | 3;

  if (op === 'up' && config.autonomyLevel < 3) {
    newLevel = (config.autonomyLevel + 1) as 1 | 2 | 3;
  } else if (op === 'down' && config.autonomyLevel > 1) {
    newLevel = (config.autonomyLevel - 1) as 1 | 2 | 3;
  } else {
    newLevel = config.autonomyLevel;
  }

  return {
    config: { ...config, autonomyLevel: newLevel },
    description: newLevel !== config.autonomyLevel
      ? `autonomy: ${config.autonomyLevel} → ${newLevel}`
      : `autonomy: unchanged (at ${newLevel})`,
  };
}

export function mutateBudget(config: GenotypeConfig): { config: GenotypeConfig; description: string } {
  const ops: ('up' | 'down')[] = ['up', 'down'];
  const op = pickRandom(ops);
  const delta = Math.max(5, Math.round(config.dailyBudget * 0.25));
  let newBudget: number;

  if (op === 'up') {
    newBudget = Math.min(200, config.dailyBudget + delta);
  } else {
    newBudget = Math.max(5, config.dailyBudget - delta);
  }

  return {
    config: { ...config, dailyBudget: newBudget },
    description: newBudget !== config.dailyBudget
      ? `budget: ${config.dailyBudget} → ${newBudget} (${delta})`
      : `budget: unchanged (${newBudget})`,
  };
}

export const MUTATION_OPERATORS: Record<MutationOperator, (config: GenotypeConfig) => { config: GenotypeConfig; description: string }> = {
  model: mutateModel,
  systemPrompt: mutateSystemPrompt,
  personality: mutatePersonality,
  tools: mutateTools,
  autonomy: mutateAutonomy,
  budget: mutateBudget,
};

export function applyRandomMutation(
  config: GenotypeConfig,
  genotypeId: string,
  mutationRate?: number,
): { genotypeConfig: GenotypeConfig; results: MutationResult[] } {
  const operators = Object.keys(MUTATION_OPERATORS) as MutationOperator[];
  const rate = mutationRate ?? 0.3;
  const results: MutationResult[] = [];
  let currentConfig = { ...config };

  for (const op of operators) {
    if (Math.random() < rate) {
      const result = MUTATION_OPERATORS[op](currentConfig);
      currentConfig = result.config;
      results.push({ operator: op, genotypeId, description: result.description });
    }
  }

  if (results.length === 0) {
    const op = pickRandom(operators);
    const result = MUTATION_OPERATORS[op](currentConfig);
    currentConfig = result.config;
    results.push({ operator: op, genotypeId, description: result.description });
  }

  return { genotypeConfig: currentConfig, results };
}

export function mutateConfig(
  config: GenotypeConfig,
  operator: MutationOperator,
): { config: GenotypeConfig; description: string } {
  return MUTATION_OPERATORS[operator](config);
}
