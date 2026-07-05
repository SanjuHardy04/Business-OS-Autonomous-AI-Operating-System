import type { PsycheConfig } from './types';

export function createDefaultPsycheConfig(): PsycheConfig {
  return {
    activeFrameworks: ['cialdini', 'aida', 'pas'],
    brandTone: 'professional',
    targetAudience: '',
    keyPainPoints: [],
    hooksPerGeneration: 10,
    maxHookLength: 60,
  };
}
