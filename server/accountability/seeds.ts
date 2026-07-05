import { AccountabilityProfileSchema, type AccountabilityProfile, BASELINE_SCORE } from './types';

const NOW = new Date().toISOString();

function baselineProfile(agentId: string, agentName: string): AccountabilityProfile {
  return AccountabilityProfileSchema.parse({
    agentId,
    agentName,
    currentScore: BASELINE_SCORE,
    previousScore: BASELINE_SCORE,
    currentThreshold: 'normal',
    lastCalculationTime: NOW,
    scoreHistory: [],
    metricBuckets: {
      approvalEvents: [],
      correctionEvents: [],
      escalationEvents: [],
      costEvents: [],
      ratingEvents: [],
      incidentEvents: [],
    },
    createdAt: NOW,
    updatedAt: NOW,
  });
}

export const seedAccountabilityProfiles: AccountabilityProfile[] = [
  baselineProfile('master-orchestrator-ai', 'Master Orchestrator'),

  baselineProfile('execops-head-ai', 'ExecOps Head AI'),
  baselineProfile('ceo-ai', 'CEO AI'),
  baselineProfile('cfo-ai', 'CFO AI'),
  baselineProfile('cto-ai', 'CTO AI'),
  baselineProfile('finops-ai', 'FinOps AI'),
  baselineProfile('vendor-ai', 'Vendor AI'),

  baselineProfile('secrisk-head-ai', 'SecRisk Head AI'),
  baselineProfile('security-ai', 'Security AI'),
  baselineProfile('risk-ai', 'Risk AI'),
  baselineProfile('compliance-ai', 'Compliance AI'),
  baselineProfile('incident-ai', 'Incident AI'),
  baselineProfile('legal-ai', 'Legal AI'),

  baselineProfile('eng-head-ai', 'Engineering Head AI'),
  baselineProfile('engineering-ai', 'Engineering AI'),
  baselineProfile('infra-ai', 'Infrastructure AI'),
  baselineProfile('voice-ai', 'Voice AI'),
  baselineProfile('qa-ai', 'QA AI'),
  baselineProfile('modeleval-ai', 'Model Eval AI'),
  baselineProfile('product-ai', 'Product AI'),
  baselineProfile('data-ai', 'Data AI'),

  baselineProfile('mktg-head-ai', 'Marketing Head AI'),
  baselineProfile('marketing-ai', 'Marketing AI'),
  baselineProfile('content-ai', 'Content AI'),
  baselineProfile('social-media-ai', 'Social Media AI'),
  baselineProfile('growth-ai', 'Growth AI'),
  baselineProfile('analytics-ai', 'Analytics AI'),
  baselineProfile('creative-ai', 'Creative AI'),
  baselineProfile('reputation-ai', 'Reputation AI'),

  baselineProfile('sales-head-ai', 'Sales Head AI'),
  baselineProfile('sales-ai', 'Sales AI'),
  baselineProfile('customer-support-ai', 'Customer AI'),
  baselineProfile('research-ai', 'Research AI'),
  baselineProfile('comp-intel-ai', 'Competitive Intel AI'),
  baselineProfile('knowledge-ai', 'Knowledge AI'),

  baselineProfile('growth-architect', 'Growth Architect'),
  baselineProfile('psyche-marketing-ai', 'Psyche Marketing Architect'),
  baselineProfile('ai-influencer-creator', 'AI Influencer Creator'),
];

export const SEED_AGENTS: { id: string; name: string }[] = seedAccountabilityProfiles.map(p => ({
  id: p.agentId,
  name: p.agentName,
}));
