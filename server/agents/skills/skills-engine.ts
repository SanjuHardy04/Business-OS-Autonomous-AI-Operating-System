import { SEED_SKILLS, getSeedSkillById, getSeedSkillByName } from './skills-seeds';
import type { SkillDefinition, SkillQuery, SkillInstallResult } from './skills-types';
import { agentConfigStore } from '../agent-config-store';

function matchesQuery(skill: SkillDefinition, query: string): boolean {
  const lower = query.toLowerCase();
  return (
    skill.manifest.id.includes(lower) ||
    skill.manifest.name.toLowerCase().includes(lower) ||
    skill.manifest.description.toLowerCase().includes(lower) ||
    skill.manifest.tags.some(t => t.toLowerCase().includes(lower)) ||
    skill.manifest.category.toLowerCase().includes(lower)
  );
}

export class SkillsEngine {
  private readonly installMap = new Map<string, Map<string, string[]>>();

  list(category?: string): SkillDefinition[] {
    let skills = SEED_SKILLS;
    if (category) {
      skills = skills.filter(s => s.manifest.category === category);
    }
    return skills.map(s => ({ ...s }));
  }

  search(query: Partial<SkillQuery>): { total: number; items: SkillDefinition[] } {
    const q = { query: '', limit: 20, offset: 0, ...query };
    let items = SEED_SKILLS;
    if (q.query) {
      items = items.filter(s => matchesQuery(s, q.query));
    }
    if (q.category) {
      items = items.filter(s => s.manifest.category === q.category);
    }
    if (q.tag) {
      items = items.filter(s => s.manifest.tags.includes(q.tag));
    }
    const total = items.length;
    const sliced = items.slice(q.offset, q.offset + q.limit);
    return { total, items: sliced.map(s => ({ ...s })) };
  }

  get(idOrName: string): SkillDefinition | undefined {
    const seed = getSeedSkillByName(idOrName) ?? getSeedSkillById(idOrName);
    if (!seed) return undefined;
    return { ...seed };
  }

  getInstalledSkills(agentId: string): SkillDefinition[] {
    const agentInstalls = this.installMap.get(agentId);
    if (!agentInstalls) return [];
    const skills: SkillDefinition[] = [];
    for (const skillId of agentInstalls.keys()) {
      const seed = getSeedSkillById(skillId);
      if (seed) skills.push({ ...seed });
    }
    return skills;
  }

  getInstalledSkillIds(agentId: string): string[] {
    return Array.from(this.installMap.get(agentId)?.keys() ?? []);
  }

  install(agentId: string, skillId: string): SkillInstallResult {
    const config = agentConfigStore.get(agentId);
    if (!config) {
      return {
        agentId, skillId, skillName: '',
        status: 'failed', installedTools: [],
        warnings: [`Agent "${agentId}" not found`],
      };
    }

    const skill = getSeedSkillById(skillId);
    if (!skill) {
      return {
        agentId, skillId, skillName: '',
        status: 'failed', installedTools: [],
        warnings: [`Skill "${skillId}" not found`],
      };
    }

    const agentInstalls = this.installMap.get(agentId);
    if (agentInstalls?.has(skillId)) {
      return {
        agentId, skillId, skillName: skill.manifest.name,
        status: 'failed', installedTools: [],
        warnings: [`Skill "${skill.manifest.name}" is already installed on agent "${agentId}"`],
      };
    }

    const warnings: string[] = [];
    const existingTools = new Set(config.toolNames ?? []);
    const newTools: string[] = [];

    for (const tool of skill.tools) {
      if (existingTools.has(tool)) {
        warnings.push(`Tool "${tool}" already configured on agent — skipped`);
      } else {
        newTools.push(tool);
        existingTools.add(tool);
      }
    }

    if (!agentInstalls) {
      this.installMap.set(agentId, new Map());
    }
    this.installMap.get(agentId)!.set(skillId, [...newTools]);

    config.toolNames = Array.from(existingTools);

    if (skill.promptFragments.length > 0) {
      const existingPrompt = config.systemPrompt ?? '';
      const fragmentHeader = `\n\n[Installed Skill: ${skill.manifest.name}]\n`;
      config.systemPrompt = existingPrompt + fragmentHeader + skill.promptFragments.join('\n');
    }

    agentConfigStore.save(config);

    return {
      agentId, skillId, skillName: skill.manifest.name,
      status: 'installed', installedTools: newTools,
      warnings,
    };
  }

  uninstall(agentId: string, skillId: string): SkillInstallResult {
    const config = agentConfigStore.get(agentId);
    if (!config) {
      return {
        agentId, skillId, skillName: '',
        status: 'failed', installedTools: [],
        warnings: [`Agent "${agentId}" not found`],
      };
    }

    const skill = getSeedSkillById(skillId);
    if (!skill) {
      return {
        agentId, skillId, skillName: '',
        status: 'failed', installedTools: [],
        warnings: [`Skill "${skillId}" not found`],
      };
    }

    const agentInstalls = this.installMap.get(agentId);
    if (!agentInstalls?.has(skillId)) {
      return {
        agentId, skillId, skillName: skill.manifest.name,
        status: 'failed', installedTools: [],
        warnings: [`Skill "${skill.manifest.name}" is not installed on agent "${agentId}"`],
      };
    }

    const installedToolNames = agentInstalls.get(skillId) ?? [];
    const toolSet = new Set(config.toolNames ?? []);
    for (const tool of installedToolNames) {
      toolSet.delete(tool);
    }
    config.toolNames = Array.from(toolSet);

    if (skill.promptFragments.length > 0) {
      const fragmentHeader = `\n\n[Installed Skill: ${skill.manifest.name}]\n`;
      const fragmentBlock = fragmentHeader + skill.promptFragments.join('\n');
      const currentPrompt = config.systemPrompt ?? '';
      config.systemPrompt = currentPrompt.replace(fragmentBlock, '').trim();
    }

    agentInstalls.delete(skillId);
    if (agentInstalls.size === 0) {
      this.installMap.delete(agentId);
    }

    agentConfigStore.save(config);

    return {
      agentId, skillId, skillName: skill.manifest.name,
      status: 'uninstalled', installedTools: [],
      warnings: [],
    };
  }

  recommend(task: string, limit: number = 3): { skillId: string; name: string; confidence: number; reason: string }[] {
    if (!task.trim()) {
      return SEED_SKILLS.slice(0, limit).map(s => ({
        skillId: s.manifest.id,
        name: s.manifest.name,
        confidence: 0,
        reason: 'Default recommendation — no task provided',
      }));
    }

    const lower = task.toLowerCase();
    const taskWords = lower.split(/\s+/).filter(w => w.length > 2);
    const categoryKeywords: Record<string, string[]> = {
      productivity: ['report', 'document', 'write', 'summarize', 'note', 'meeting', 'schedule', 'calendar', 'coordinate'],
      analytics: ['data', 'analytics', 'statistics', 'chart', 'dashboard', 'sql', 'insight', 'analyze', 'visualize'],
      engineering: ['code', 'review', 'pr', 'bug', 'security', 'quality', 'refactor', 'test'],
      research: ['research', 'search', 'brief', 'investigate', 'intelligence', 'fact', 'source'],
      devops: ['monitor', 'alert', 'metric', 'incident', 'remediation', 'observability', 'deploy'],
    };

    const scored: { skill: SkillDefinition; score: number; reasons: string[] }[] = [];

    for (const skill of SEED_SKILLS) {
      let score = 0;
      const reasons: string[] = [];
      const name = skill.manifest.name.toLowerCase();

      if (name.includes(lower)) { score += 0.5; reasons.push('Name matches task'); }
      if (matchesQuery(skill, lower)) { score += 0.3; reasons.push('Description or tags match task'); }

      const relevantKeywords = categoryKeywords[skill.manifest.category] ?? [];
      const matchedKeywords = taskWords.filter(w => relevantKeywords.includes(w));
      if (matchedKeywords.length > 0) {
        score += matchedKeywords.length * 0.15;
        reasons.push(`Keywords match: ${matchedKeywords.slice(0, 3).join(', ')}`);
      }

      scored.push({ skill, score: Math.min(score, 1), reasons });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(s => ({
      skillId: s.skill.manifest.id,
      name: s.skill.manifest.name,
      confidence: Math.round(s.score * 100) / 100,
      reason: s.skill.manifest.description,
    }));
  }

  countInstalls(): number {
    let count = 0;
    for (const agentInstalls of this.installMap.values()) {
      count += agentInstalls.size;
    }
    return count;
  }

  reset(): void {
    this.installMap.clear();
  }
}

export const skillsEngine = new SkillsEngine();
