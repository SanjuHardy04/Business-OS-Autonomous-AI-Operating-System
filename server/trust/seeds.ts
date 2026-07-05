import { TRUST_LEVELS, type TrustLevel, type TrustProfile } from './types';

const NOW = new Date().toISOString();

function l1Profile(agentId: string, agentName: string): TrustProfile {
  return {
    agentId,
    agentName,
    currentLevel: 'L1',
    currentLevelSince: NOW,
    highestLevel: 'L1',
    lowestLevel: 'L1',
    promotionCount: 0,
    demotionCount: 0,
    frozen: false,
    frozenUntil: null,
    maxLevel: null,
    minLevel: null,
    stats: {
      totalDrafts: 0,
      approvedDrafts: 0,
      rejectedDrafts: 0,
      approvalRate: 0,
      autoActions: 0,
      autoSuccesses: 0,
      autoFailures: 0,
      policyViolations: 0,
      securityIncidents: 0,
      customerComplaints: 0,
      financialLosses: 0,
      lastActionTime: null,
      lastPromotionCheck: null,
    },
    history: [],
    createdAt: NOW,
    updatedAt: NOW,
  };
}

export const seedTrustProfiles: TrustProfile[] = [
  // Master Orchestrator
  l1Profile('master-orchestrator-ai', 'Master Orchestrator'),

  // Executive & Financial Operations
  l1Profile('execops-head-ai', 'ExecOps Head AI'),
  l1Profile('ceo-ai', 'CEO AI'),
  l1Profile('cfo-ai', 'CFO AI'),
  l1Profile('cto-ai', 'CTO AI'),
  l1Profile('finops-ai', 'FinOps AI'),
  l1Profile('vendor-ai', 'Vendor AI'),

  // Security, Risk & Compliance
  l1Profile('secrisk-head-ai', 'SecRisk Head AI'),
  l1Profile('security-ai', 'Security AI'),
  l1Profile('risk-ai', 'Risk AI'),
  l1Profile('compliance-ai', 'Compliance AI'),
  l1Profile('incident-ai', 'Incident AI'),
  l1Profile('legal-ai', 'Legal AI'),

  // Core Engineering & Product Delivery
  l1Profile('eng-head-ai', 'Engineering Head AI'),
  l1Profile('engineering-ai', 'Engineering AI'),
  l1Profile('infra-ai', 'Infrastructure AI'),
  l1Profile('voice-ai', 'Voice AI'),
  l1Profile('qa-ai', 'QA AI'),
  l1Profile('modeleval-ai', 'Model Eval AI'),
  l1Profile('product-ai', 'Product AI'),
  l1Profile('data-ai', 'Data AI'),

  // Marketing, Growth & Analytics
  l1Profile('mktg-head-ai', 'Marketing Head AI'),
  l1Profile('marketing-ai', 'Marketing AI'),
  l1Profile('content-ai', 'Content AI'),
  l1Profile('social-media-ai', 'Social Media AI'),
  l1Profile('growth-ai', 'Growth AI'),
  l1Profile('analytics-ai', 'Analytics AI'),
  l1Profile('creative-ai', 'Creative AI'),
  l1Profile('reputation-ai', 'Reputation AI'),

  // Sales, Intelligence & Support
  l1Profile('sales-head-ai', 'Sales Head AI'),
  l1Profile('sales-ai', 'Sales AI'),
  l1Profile('customer-support-ai', 'Customer AI'),
  l1Profile('research-ai', 'Research AI'),
  l1Profile('comp-intel-ai', 'Competitive Intel AI'),
  l1Profile('knowledge-ai', 'Knowledge AI'),

  // Growth, Psyche & Influencer
  l1Profile('growth-architect', 'Growth Architect'),
  l1Profile('psyche-marketing-ai', 'Psyche Marketing Architect'),
  l1Profile('ai-influencer-creator', 'AI Influencer Creator'),
];

export const SEED_AGENTS: { id: string; name: string }[] = seedTrustProfiles.map(p => ({
  id: p.agentId,
  name: p.agentName,
}));
