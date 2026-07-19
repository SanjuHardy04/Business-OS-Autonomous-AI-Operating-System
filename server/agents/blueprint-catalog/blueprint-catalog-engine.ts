import { STANDARD_BLUEPRINTS, getSeedById, getSeedByName } from './blueprint-catalog-seeds';
import { CatalogEntrySchema, type CatalogEntry, type CatalogQuery, type DeployCatalogEntry, type DeployResult, type BlueprintRecommendation } from './blueprint-catalog-types';
import { agentConfigStore } from '../agent-config-store';
import { blueprintSystem } from '../blueprint';
import { AgentConfigSchema } from '../agent-config-types';

function generateAgentId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

function matchesQuery(entry: CatalogEntry, query: string): boolean {
  const lower = query.toLowerCase();
  return (
    entry.id.includes(lower) ||
    entry.name.toLowerCase().includes(lower) ||
    entry.description.toLowerCase().includes(lower) ||
    entry.tags.some(t => t.toLowerCase().includes(lower)) ||
    entry.category.toLowerCase().includes(lower)
  );
}

export class CatalogEngine {
  list(category?: string): CatalogEntry[] {
    let entries = STANDARD_BLUEPRINTS;
    if (category) {
      entries = entries.filter(e => e.category === category);
    }
    return entries.map(e => CatalogEntrySchema.parse(e));
  }

  search(query: Partial<CatalogQuery>): { total: number; items: CatalogEntry[] } {
    const q = { query: '', limit: 20, offset: 0, ...query };
    let items = STANDARD_BLUEPRINTS;
    if (q.query) {
      items = items.filter(e => matchesQuery(e, q.query));
    }
    if (q.category) {
      items = items.filter(e => e.category === q.category);
    }
    if (q.tag) {
      items = items.filter(e => e.tags.includes(q.tag));
    }
    const total = items.length;
    const sliced = items.slice(q.offset, q.offset + q.limit);
    return { total, items: sliced.map(e => CatalogEntrySchema.parse(e)) };
  }

  get(name: string): CatalogEntry | undefined {
    const entry = getSeedByName(name) ?? getSeedById(name);
    if (!entry) return undefined;
    return CatalogEntrySchema.parse(entry);
  }

  deploy(input: DeployCatalogEntry): DeployResult {
    const entry = getSeedByName(input.name);
    if (!entry) {
      return { agentId: '', name: input.name, status: 'failed', warnings: [`Blueprint "${input.name}" not found in catalog`] };
    }

    const agentId = input.agentId ?? generateAgentId(entry.name);

    if (agentConfigStore.has(agentId)) {
      return { agentId, name: entry.name, status: 'failed', warnings: [`Agent "${agentId}" already exists`] };
    }

    try {
      const config = AgentConfigSchema.parse({
        id: agentId,
        name: entry.name,
        role: entry.role,
        model: entry.model,
        autonomyLevel: entry.autonomyLevel,
        tier: entry.tier,
        departmentId: entry.departmentId,
        dailyBudget: entry.dailyBudget,
        icon: entry.icon,
        accentColor: entry.accentColor,
        systemPrompt: entry.systemPrompt,
        toolNames: entry.toolNames,
      });

      agentConfigStore.save(config);
      blueprintSystem.transition(agentId, 'deploy');

      return { agentId, name: entry.name, status: 'deployed', warnings: [] };
    } catch (e: any) {
      return { agentId, name: entry.name, status: 'failed', warnings: [`Deploy failed: ${e.message}`] };
    }
  }

  recommend(task: string, limit: number = 3): BlueprintRecommendation[] {
    if (!task.trim()) {
      return STANDARD_BLUEPRINTS.slice(0, limit).map(e => ({
        blueprintId: e.id,
        name: e.name,
        confidence: 0,
        reason: 'Default recommendation — no task provided',
      }));
    }

    const lower = task.toLowerCase();
    const taskWords = lower.split(/\s+/).filter(w => w.length > 2);
    const categoryKeywords: Record<string, string[]> = {
      support: ['customer', 'support', 'help', 'ticket', 'email', 'inquiry', 'helpdesk'],
      analytics: ['data', 'analytics', 'report', 'chart', 'dashboard', 'sql', 'insight', 'analyze'],
      engineering: ['code', 'review', 'pr', 'pull request', 'bug', 'security', 'quality'],
      productivity: ['schedule', 'calendar', 'meeting', 'reminder', 'note', 'scribe', 'coordinate'],
      devops: ['monitor', 'alert', 'metric', 'devops', 'observability', 'incident', 'remediation'],
      research: ['research', 'search', 'brief', 'summarize', 'investigate', 'intelligence'],
    };

    const scored: { entry: CatalogEntry; score: number; reasons: string[] }[] = [];

    for (const entry of STANDARD_BLUEPRINTS) {
      let score = 0;
      const reasons: string[] = [];

      if (entry.name.toLowerCase().includes(lower)) { score += 0.5; reasons.push('Name matches task'); }
      if (matchesQuery(entry, lower)) { score += 0.3; reasons.push('Description or tags match task'); }

      const relevantKeywords = categoryKeywords[entry.category] ?? [];
      const matchedKeywords = taskWords.filter(w => relevantKeywords.includes(w));
      if (matchedKeywords.length > 0) {
        score += matchedKeywords.length * 0.15;
        reasons.push(`Keywords match: ${matchedKeywords.slice(0, 3).join(', ')}`);
      }

      scored.push({ entry, score: Math.min(score, 1), reasons });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(s => ({
      blueprintId: s.entry.id,
      name: s.entry.name,
      confidence: Math.round(s.score * 100) / 100,
      reason: s.entry.description,
    }));
  }
}

export const catalogEngine = new CatalogEngine();
