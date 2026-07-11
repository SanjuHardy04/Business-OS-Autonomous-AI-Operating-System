import { logger } from '../observability/logger';
import { ApprovalRequest } from './types';
import { getPendingApprovals, addApproval } from './store';
import { HOUR_MS } from '../constants';

export const SEED_APPROVALS: ApprovalRequest[] = [
  {
    id: 'appr-seed-001',
    agentId: 'agent-support-01',
    agentName: 'Customer Support AI',
    department: 'Sales, Intelligence & Support',
    action: 'Escalate refund request over $500 threshold',
    description: 'Customer #2847 requesting $750 refund for service outage. Exceeds auto-handle limit.',
    category: 'customer-comm',
    level: 'L2',
    riskLevel: 'high',
    riskScore: 78,
    confidence: 82,
    estimatedCost: 750,
    amount: 750,
    recommendation: 'review-carefully',
    recommendationRationale: 'High-risk pattern detected — founder approval required. Amount $750 exceeds L2 threshold ($100).',
    alternatives: [
      'Reduce amount to under $100 for auto-approval',
      'Offer $500 credit + 1 month free ($87). Total $587 vs requested $750.',
      'Defer decision for 4 hours',
    ],
    risks: [
      'Risk score 78/100 — exercise caution',
      'Financial impact: $750.00',
      'Customer-facing action — reputation impact',
    ],
    rollbackPlan: 'Refund can be reversed within 48 hours if rejected by finance.',
    resourceIds: [],
    status: 'pending',
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    expiresAt: new Date(Date.now() + 7200000).toISOString(),
    escalationCount: 1,
    lastEscalatedAt: new Date(Date.now() - HOUR_MS).toISOString(),
  },
  {
    id: 'appr-seed-002',
    agentId: 'agent-mktg-01',
    agentName: 'Marketing AI',
    department: 'Marketing, Growth & Analytics',
    action: 'Approve weekly Google Ads campaign budget increase',
    description: 'Increase weekly Google Ads budget from $200 to $350 based on 4.2x ROAS performance last week.',
    category: 'spending',
    level: 'L2',
    riskLevel: 'medium',
    riskScore: 55,
    confidence: 91,
    estimatedCost: 150,
    amount: 150,
    recommendation: 'approve',
    recommendationRationale: 'High confidence (91%), ROAS positive. Amount within medium-risk range.',
    alternatives: [
      'Keep budget at $200 for another week',
      'Increase to $300 instead of $350',
      'Defer decision for 24 hours',
    ],
    risks: [
      'Financial impact: $150.00',
      'Ad fatigue if audience is oversaturated',
    ],
    rollbackPlan: 'Reduce budget back to $200 within 24 hours. Pause campaigns if ROAS drops below 2.5x.',
    resourceIds: [],
    status: 'pending',
    createdAt: new Date(Date.now() - HOUR_MS).toISOString(),
    expiresAt: new Date(Date.now() + 10800000).toISOString(),
    escalationCount: 0,
  },
  {
    id: 'appr-seed-003',
    agentId: 'agent-eng-01',
    agentName: 'Engineering AI',
    department: 'Core Engineering & Product Delivery',
    action: 'Deploy hotfix to production for payment gateway timeout',
    description: 'Payment gateway timeout affecting 12% of checkout flows. Fix ready, tested, and reviewed.',
    category: 'deployment',
    level: 'L2',
    riskLevel: 'high',
    riskScore: 72,
    confidence: 94,
    estimatedCost: 0,
    recommendation: 'approve',
    recommendationRationale: 'Bug affecting revenue (12% checkout failures). High confidence in fix. Business impact justifies approval.',
    alternatives: [
      'Deploy during next maintenance window (12h delay)',
      'Route to staging for 24h soak test first',
      'Defer decision for 4 hours',
    ],
    risks: [
      'Risk score 72/100 — exercise caution',
      'Non-reversible action increases urgency',
      'Production deployment carries inherent risk',
    ],
    rollbackPlan: 'Rollback to previous version via deployment pipeline. Estimated time: 5 minutes.',
    resourceIds: [],
    status: 'pending',
    createdAt: new Date(Date.now() - 1800000).toISOString(),
    expiresAt: new Date(Date.now() + 5400000).toISOString(),
    escalationCount: 0,
  },
];

export async function seedApprovals(): Promise<number> {
  const existing = getPendingApprovals();
  if (existing.length >= 3) {
    logger.info('approval', 'Approvals already seeded, skipping');
    return 0;
  }
  let seeded = 0;
  for (const appr of SEED_APPROVALS) {
    await addApproval(appr);
    seeded++;
  }
  logger.info('approval', `Seeded ${seeded} approval requests`);
  return seeded;
}
