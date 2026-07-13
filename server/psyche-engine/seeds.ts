import {
  type Interaction, type Segment, type PatternInsight,
  InteractionSchema, SegmentSchema, PatternInsightSchema,
  generatePsycheId, generateSegmentId,
} from './types';

function makeInteraction(overrides: Partial<Interaction>): Interaction {
  return InteractionSchema.parse({
    id: generatePsycheId(),
    customerId: 'seed-customer',
    agentId: 'marketing-ai',
    channel: 'support_ticket',
    context: 'Seed interaction for initial data',
    outcome: 'neutral',
    sentiment: 0,
    duration: 60,
    text: '',
    sourceReliability: 0.85,
    language: 'en',
    createdAt: new Date().toISOString(),
    ...overrides,
  });
}

function makeSegment(overrides: Partial<Segment>): Segment {
  const now = new Date().toISOString();
  return SegmentSchema.parse({
    id: generateSegmentId(),
    name: 'Seed Segment',
    size: 0,
    avgLtv: 0,
    churnRate: 0,
    activationRate: 0,
    retentionRate: 0,
    growthRate: 0,
    avgSentiment: 0,
    score: 5.0,
    dataConfidence: 0,
    status: 'collecting',
    consecutiveLowScoreDays: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

export const seedInteractions: Interaction[] = [
  makeInteraction({
    customerId: 'cust-001',
    agentId: 'sales-ai',
    channel: 'sales_call',
    context: 'Initial discovery call with enterprise prospect',
    outcome: 'positive',
    sentiment: 0.7,
    text: 'This looks promising but we need to check if it integrates with our existing tools. The pricing seems reasonable for our team size.',
    sourceReliability: 0.85,
  }),
  makeInteraction({
    customerId: 'cust-002',
    agentId: 'support-ai',
    channel: 'support_ticket',
    context: 'Customer requesting refund after 3 days',
    outcome: 'churn',
    sentiment: -0.6,
    text: 'The tool is too complicated for our team. Nobody can figure out how to use it. I want a refund.',
    sourceReliability: 0.9,
  }),
  makeInteraction({
    customerId: 'cust-003',
    agentId: 'marketing-ai',
    channel: 'pricing_page',
    context: 'Visited pricing page 3 times in one session',
    outcome: 'neutral',
    sentiment: 0,
    text: '',
    sourceReliability: 0.7,
  }),
  makeInteraction({
    customerId: 'cust-004',
    agentId: 'sales-ai',
    channel: 'email',
    context: 'Follow-up email after free trial ended',
    outcome: 'conversion',
    sentiment: 0.8,
    text: 'Just upgraded to the pro plan. The free trial sold me — especially the export feature. Don\'t want to lose access to my data.',
    sourceReliability: 0.9,
  }),
  makeInteraction({
    customerId: 'cust-005',
    agentId: 'support-ai',
    channel: 'chat',
    context: 'Live chat during onboarding',
    outcome: 'positive',
    sentiment: 0.5,
    text: 'Thanks for the quick help! I was stuck on the setup but the walkthrough cleared things up. Others like me would benefit from a video tutorial.',
    sourceReliability: 0.85,
  }),
];

export const seedSegments: Segment[] = [
  makeSegment({
    name: 'Seed Segment',
    size: 0,
    score: 5.0,
    status: 'collecting',
  }),
];

export const seedInsights: PatternInsight[] = [
  PatternInsightSchema.parse({
    id: generatePsycheId(),
    type: 'opportunity',
    title: 'Pricing page has high visit-to-conversion gap',
    description: '47% of customers who visit pricing pages 3+ times never convert. Consider adding a comparison table.',
    confidence: 0.6,
    sourceType: 'analytics',
    sampleSize: 89,
    isHypothesis: true,
    severity: 'info',
    createdAt: new Date().toISOString(),
  }),
];
