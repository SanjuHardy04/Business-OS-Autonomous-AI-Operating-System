import {
  type Interaction, type PsychologyFramework,
  PsychologyFrameworkEnum, FRAMEWORK_TRIGGER_KEYWORDS,
} from './types';

export interface TriggerMatch {
  framework: PsychologyFramework;
  confidence: number;
  matchedPhrases: string[];
}

function detectTriggersInText(text: string): TriggerMatch[] {
  if (!text || text.trim().length === 0) return [];

  const results: TriggerMatch[] = [];
  const lowerText = text.toLowerCase();

  const entries = Object.entries(FRAMEWORK_TRIGGER_KEYWORDS) as [PsychologyFramework, string[]][];

  for (const [framework, keywords] of entries) {
    const matchedPhrases: string[] = [];
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        matchedPhrases.push(keyword);
      }
    }

    if (matchedPhrases.length > 0) {
      const maxPossible = keywords.length;
      const confidence = Math.min(matchedPhrases.length / Math.max(maxPossible, 1), 1);
      results.push({
        framework,
        confidence: Math.round(confidence * 100) / 100,
        matchedPhrases,
      });
    }
  }

  return results.sort((a, b) => b.confidence - a.confidence);
}

export function identifyTriggers(interaction: Pick<Interaction, 'text'>): TriggerMatch[] {
  return detectTriggersInText(interaction.text || '');
}

export function getTriggerEffectiveness(
  interactions: Interaction[],
  targetOutcome: 'conversion' | 'positive' | 'referral' = 'conversion',
): { framework: PsychologyFramework; conversions: number; total: number; rate: number }[] {
  const frameworkStats = new Map<PsychologyFramework, { conversions: number; total: number }>();

  for (const framework of PsychologyFrameworkEnum.options) {
    frameworkStats.set(framework, { conversions: 0, total: 0 });
  }

  for (const interaction of interactions) {
    for (const framework of interaction.triggerFrameworks) {
      const stats = frameworkStats.get(framework);
      if (stats) {
        stats.total++;
        if (interaction.outcome === targetOutcome) {
          stats.conversions++;
        }
      }
    }
  }

  return Array.from(frameworkStats.entries())
    .filter(([_, stats]) => stats.total > 0)
    .map(([framework, stats]) => ({
      framework,
      conversions: stats.conversions,
      total: stats.total,
      rate: stats.total > 0 ? Math.round((stats.conversions / stats.total) * 100) / 100 : 0,
    }))
    .sort((a, b) => b.rate - a.rate);
}

export function getTriggerVariance(
  interactions: Interaction[],
  framework: PsychologyFramework,
  weeks: number,
): number {
  if (interactions.length === 0) return 0;
  const now = Date.now();
  const weekMs = 7 * 24 * 3600000;
  const weeklyRates: number[] = [];

  for (let w = 0; w < weeks; w++) {
    const weekStart = new Date(now - (w + 1) * weekMs).toISOString();
    const weekEnd = new Date(now - w * weekMs).toISOString();

    const weekInteractions = interactions.filter(
      i => i.createdAt >= weekStart && i.createdAt < weekEnd,
    );

    if (weekInteractions.length === 0) continue;

    const triggered = weekInteractions.filter(i =>
      i.triggerFrameworks.includes(framework),
    ).length;

    weeklyRates.push(triggered / weekInteractions.length);
  }

  if (weeklyRates.length < 2) return 0;

  const mean = weeklyRates.reduce((s, r) => s + r, 0) / weeklyRates.length;
  const variance = weeklyRates.reduce((s, r) => s + (r - mean) ** 2, 0) / weeklyRates.length;
  const stdDev = Math.sqrt(variance);

  const meanAbs = Math.abs(mean);
  if (meanAbs === 0) return 0;

  return Math.round((stdDev / meanAbs) * 100) / 100;
}
