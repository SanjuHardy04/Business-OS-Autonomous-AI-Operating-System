import { ALL_AGENTS } from '../seed-data';
import { agentConfigStore } from './agent-config-store';
import type { AgentConfig } from './agent-config-types';
import { logger } from '../observability/logger';

export function seedAgentConfigs(): number {
  agentConfigStore.init();
  if (agentConfigStore.size > 0) return 0;
  let count = 0;
  const PERSONALITY_MAP: Record<string, string> = {
    'ceo-ai': 'the-executive',
    'cfo-ai': 'the-analyst',
    'coo-ai': 'the-executive',
    'marketing-agent': 'the-creator',
    'head-of-engineering': 'the-analyst',
    'support-agent': 'the-helper',
  };

  for (const agent of ALL_AGENTS) {
    const config: AgentConfig = {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      model: agent.model,
      backupModel: agent.backupModel,
      autonomyLevel: agent.autonomyLevel,
      tier: agent.tier,
      departmentId: agent.departmentId,
      departmentHeadId: agent.departmentHeadId,
      dailyBudget: agent.dailyBudget,
      icon: agent.icon,
      accentColor: agent.accentColor,
      useSystemKey: agent.useSystemKey,
      personalityProfileId: PERSONALITY_MAP[agent.id],
    };
    try {
      agentConfigStore.save(config);
      count++;
    } catch (err) {
      logger.warn('agent-config-seeds', `Failed to seed config for ${agent.id}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  logger.info('agent-config-seeds', `Seeded ${count} agent configs`);
  return count;
}
