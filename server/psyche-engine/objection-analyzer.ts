import {
  type Interaction, type ObjectionCategory,
  ObjectionCategoryEnum, OBJECTION_PATTERNS,
} from './types';
import { getConfig } from './config';

export interface ObjectionResult {
  categories: ObjectionCategory[];
  phrases: string[];
}

function detectObjectionsInText(text: string, timeoutMs: number): ObjectionResult {
  const categories: Set<ObjectionCategory> = new Set();
  const phrases: string[] = [];
  const startTime = Date.now();

  const entries = Object.entries(OBJECTION_PATTERNS) as [ObjectionCategory, RegExp[]][];
  for (const [category, patterns] of entries) {
    if (Date.now() - startTime > timeoutMs) break;
    if (category === 'unknown') continue;
    for (const regex of patterns) {
      if (Date.now() - startTime > timeoutMs) break;
      if (regex.test(text)) {
        categories.add(category);
        const match = text.match(regex);
        if (match && match[0]) {
          const phrase = match[0].trim().toLowerCase();
          if (!phrases.includes(phrase)) {
            phrases.push(phrase);
          }
        }
      }
    }
  }

  if (categories.size === 0) {
    categories.add('unknown' as ObjectionCategory);
  }

  return {
    categories: Array.from(categories),
    phrases: phrases.slice(0, 5),
  };
}

export function analyzeInteraction(interaction: Interaction): ObjectionResult {
  const config = getConfig();

  if (!interaction.text || interaction.text.trim().length === 0) {
    return { categories: ['unknown'], phrases: [] };
  }

  return detectObjectionsInText(interaction.text, config.objectionTimeoutMs);
}

export function analyzeInteractionBatch(interactions: Interaction[]): Map<string, ObjectionResult> {
  const results = new Map<string, ObjectionResult>();
  for (const interaction of interactions) {
    results.set(interaction.id, analyzeInteraction(interaction));
  }
  return results;
}

export function getTopObjections(
  interactions: Interaction[],
  topN = 5,
): { category: ObjectionCategory; count: number; percentage: number }[] {
  const counts = new Map<ObjectionCategory, number>();
  let total = 0;

  for (const interaction of interactions) {
    for (const cat of interaction.objectionCategories) {
      counts.set(cat, (counts.get(cat) || 0) + 1);
      total++;
    }
  }

  if (total === 0) return [];

  return Array.from(counts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, topN);
}

export function getObjectionTrend(
  interactions: Interaction[],
  category: ObjectionCategory,
): { total: number; percentage: number } {
  const total = interactions.length;
  if (total === 0) return { total: 0, percentage: 0 };

  const matching = interactions.filter(i =>
    i.objectionCategories.includes(category)
  ).length;

  return { total: matching, percentage: Math.round((matching / total) * 100) };
}
