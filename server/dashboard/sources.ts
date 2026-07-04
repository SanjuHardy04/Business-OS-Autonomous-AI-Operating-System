import type { DataSource } from './types';

export function manual(enteredBy = 'founder'): DataSource {
  return { type: 'manual', enteredBy, enteredAt: new Date().toISOString() };
}

export function webhook(source: string): DataSource {
  return { type: 'webhook', source, receivedAt: new Date().toISOString() };
}

export function aura(): DataSource {
  return { type: 'aura', source: 'aura-dashboard', lastSync: new Date().toISOString() };
}

export function calculated(formula: string, ...inputs: string[]): DataSource {
  return { type: 'calculated', formula, inputs };
}

export function budget(from: string): DataSource {
  return { type: 'budget', from };
}

export function estimated(method: string): DataSource {
  return { type: 'estimated', method };
}

export function billed(provider: string): DataSource {
  return { type: 'billed', provider, period: new Date().toISOString().slice(0, 7) };
}

export function internal(component: string): DataSource {
  return { type: 'internal', component };
}

export function unknown(): DataSource {
  return { type: 'unknown' };
}

export function sourceLabel(source: DataSource): string {
  switch (source.type) {
    case 'manual': return '📝 Manual';
    case 'webhook': return `💳 ${source.source}`;
    case 'aura': return '🟢 Aura';
    case 'calculated': return '🧮 Calculated';
    case 'budget': return '📊 Budget';
    case 'estimated': return '🤖 Estimated';
    case 'billed': return '💰 Billed';
    case 'internal': return '🔍 Internal';
    case 'unknown': return '⚠️ Unknown';
  }
}

export function isFresh(source: DataSource, maxAgeMinutes = 60): boolean {
  if (source.type === 'unknown') return false;
  if (source.type === 'manual' || source.type === 'calculated' || source.type === 'budget' || source.type === 'estimated' || source.type === 'internal') return true;
  if (source.type === 'aura' && source.lastSync) {
    const age = Date.now() - new Date(source.lastSync).getTime();
    return age < maxAgeMinutes * 60 * 1000;
  }
  if (source.type === 'webhook') {
    const age = Date.now() - new Date(source.receivedAt).getTime();
    return age < maxAgeMinutes * 60 * 1000;
  }
  return false;
}
