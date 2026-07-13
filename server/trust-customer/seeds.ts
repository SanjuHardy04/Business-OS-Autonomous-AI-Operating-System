import { type AgentTrustProfile, AgentTrustProfileSchema } from './types';

const AGENT_NAMES: Record<string, { name: string; dept: string }> = {
  'master-orchestrator-ai': { name: 'Master Orchestrator', dept: 'orchestration' },
  'sales-ai': { name: 'Sales AI', dept: 'sales' },
  'support-ai': { name: 'Support AI', dept: 'support' },
  'marketing-ai': { name: 'Marketing AI', dept: 'marketing' },
  'onboarding-ai': { name: 'Onboarding AI', dept: 'customer-success' },
};

function makeProfile(agentId: string): AgentTrustProfile {
  const meta = AGENT_NAMES[agentId] || { name: agentId, dept: 'unknown' };
  const now = new Date().toISOString();
  return AgentTrustProfileSchema.parse({
    agentId,
    agentName: meta.name,
    dept: meta.dept,
    totalClaimsScored: 0,
    avgConfidence: 1.0,
    minConfidence: 1.0,
    maxConfidence: 1.0,
    citationsGenerated: 0,
    citationsResolved: 0,
    citationsFailed: 0,
    messagesBlocked: 0,
    messagesSent: 0,
    selfCorrections: 0,
    transparencyViolations: 0,
    lastClaimTime: null,
    createdAt: now,
    updatedAt: now,
  });
}

export const seedAgentTrustProfiles: AgentTrustProfile[] = Object.keys(AGENT_NAMES).map(makeProfile);
