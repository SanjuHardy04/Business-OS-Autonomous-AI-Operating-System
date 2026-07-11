import { logger } from '../observability/logger';
import { addEntry, getAllEntries } from './store';
import { computeVector } from './vector';
import {
  generateKnowledgeId, KnowledgeEntrySchema,
  type KnowledgeEntry, type VectorRecord,
  type KnowledgeCategory,
} from './types';

function log(level: string, msg: string) {
  const ts = new Date().toISOString();
  logger.error('knowledge-seeds', `[${ts}] [${level}] ${msg}`);
}

const seedDocs: { title: string; content: string; category: KnowledgeCategory; sourceAgent: string; trustLevel: number; score: number; tags: string[]; accessLevel: KnowledgeEntry['accessLevel'] }[] = [
  {
    title: 'AethOS Security Policy — Credential Management',
    category: 'policy',
    sourceAgent: 'secrisk-head-ai',
    trustLevel: 5,
    score: 9.2,
    tags: ['security', 'credentials', 'policy'],
    accessLevel: 'founder',
    content: `All API keys, tokens, and passwords must be stored in the system secrets vault only.
Never hardcode credentials in source code, configuration files, or environment files that are committed to version control.
Credential rotation occurs every 90 days. Breach notification must happen within 1 hour of detection.
Access to production credentials requires L4 clearance or higher.`,
  },
  {
    title: 'AethOS Code Review Standards',
    category: 'sop',
    sourceAgent: 'eng-head-ai',
    trustLevel: 5,
    score: 9.5,
    tags: ['engineering', 'code-review', 'standards'],
    accessLevel: 'l3',
    content: `All pull requests require at least one approved review before merging.
TypeScript strict mode is mandatory. No "any" types allowed in production code.
Zod validation required on all external inputs including API endpoints and environment variables.
Every new feature must include error boundary tests and edge case coverage.
Bundle size increases above 10KB require engineering lead approval.`,
  },
  {
    title: 'AethOS AI Agent Governance Rules',
    category: 'policy',
    sourceAgent: 'execops-head-ai',
    trustLevel: 5,
    score: 9.8,
    tags: ['ai', 'governance', 'agents'],
    accessLevel: 'founder',
    content: `No AI agent may execute destructive operations (delete, destroy, terminate) without explicit founder approval.
AI agents operate on a trust-tier system (L1-L5). Each tier has defined authority boundaries.
Weekly accountability scoring is mandatory for all autonomous agents.
Agents with accountability scores below 3.0 for two consecutive weeks are automatically frozen.
Cross-department agent communication must be logged and auditable.`,
  },
  {
    title: 'AethOS Incident Response Playbook',
    category: 'sop',
    sourceAgent: 'incident-ai',
    trustLevel: 4,
    score: 9.0,
    tags: ['incident', 'response', 'security'],
    accessLevel: 'l4',
    content: `Tier 1: Automated alert triggers immediate notification to incident-ai agent.
Tier 2: Incident-ai assesses severity and assigns response team within 5 minutes.
Tier 3: Critical incidents escalate to founder via SMS and dashboard alert within 2 minutes.
All incidents must have a post-mortem within 24 hours of resolution.
Severity matrix: Critical (data loss/breach), High (service outage), Medium (performance degradation), Low (cosmetic).`,
  },
  {
    title: 'AethOS Revenue Model & Pricing',
    category: 'business',
    sourceAgent: 'cfo-ai',
    trustLevel: 5,
    score: 9.3,
    tags: ['revenue', 'pricing', 'business-model'],
    accessLevel: 'l3',
    content: `Three-tier subscription: Basic ($499/mo), Pro ($1,499/mo), Enterprise (custom).
Revenue target: $1M ARR within 12 months of launch.
Customer acquisition cost target: <$500 per customer.
Monthly churn rate target: <5%.
Revenue distribution: 60% subscriptions, 30% usage-based AI credits, 10% white-label licensing.`,
  },
  {
    title: 'AethOS LLM Cost Optimization Rules',
    category: 'sop',
    sourceAgent: 'infra-ai',
    trustLevel: 5,
    score: 9.1,
    tags: ['cost', 'llm', 'optimization'],
    accessLevel: 'l3',
    content: `Use claude-haiku for simple classification and extraction tasks.
Use claude-sonnet for standard reasoning tasks.
Use claude-opus only for complex multi-step reasoning or when sonnet fails.
Cache LLM responses for identical prompts using prompt hash as key. TTL: 24 hours.
Batch embedding generation during low-traffic periods.
Log every LLM call with model, tokens, cost, and latency metadata.
Monthly LLM cost budget: $2,000 soft cap, $5,000 hard cap.`,
  },
  {
    title: 'AethOS Employee & Contractor Onboarding',
    category: 'sop',
    sourceAgent: 'execops-head-ai',
    trustLevel: 4,
    score: 8.7,
    tags: ['onboarding', 'hr', 'employees'],
    accessLevel: 'l3',
    content: `New team members receive system access within 24 hours of signed agreement.
Standard onboarding includes: system architecture overview, AI agent interaction guide, security briefing.
All contractors sign NDA before receiving any system access.
Access revocation occurs within 1 hour of contract termination.
Monthly access audit reviews all active accounts.`,
  },
  {
    title: 'AethOS Marketing Strategy — Q3 2025',
    category: 'strategy',
    sourceAgent: 'mktg-head-ai',
    trustLevel: 4,
    score: 8.5,
    tags: ['marketing', 'strategy', 'q3'],
    accessLevel: 'public',
    content: `Focus on developer community through Twitter/X, GitHub, and Hacker News presence.
Weekly technical blog posts demonstrating AI agent capabilities.
Monthly demo webinars targeting CTOs and engineering leaders.
Content pillars: AI operations, autonomous agents, business automation, system design.
Target publications: TechCrunch, VentureBeat, The Information.
Launch partner program with 10 beta customers for case studies.`,
  },
];

export async function seedKnowledgeBase(): Promise<number> {
  const existing = getAllEntries();
  const existingTitles = new Set(existing.map(e => e.title));
  let count = 0;
  for (const doc of seedDocs) {
    if (existingTitles.has(doc.title)) {
      log('INFO', `Skipped (exists): "${doc.title}"`);
      continue;
    }
    const id = generateKnowledgeId();
    const now = new Date().toISOString();
    const entry: KnowledgeEntry = KnowledgeEntrySchema.parse({
      id,
      category: doc.category,
      title: doc.title,
      content: doc.content,
      sourceAgent: doc.sourceAgent,
      sourceAgentTrustLevel: doc.trustLevel,
      sourceAgentScore: doc.score,
      tags: doc.tags,
      accessLevel: doc.accessLevel,
      confidence: 0.95,
      createdAt: now,
      updatedAt: now,
      accessedCount: 0,
      lastAccessedAt: null,
      archived: false,
    });
    const vec = await computeVector(doc.content);
    const vectorRecord: VectorRecord = {
      id: `v-${id}`,
      knowledgeId: id,
      vector: vec,
      model: 'local',
    };
    const ok = await addEntry(entry, vectorRecord);
    if (ok) {
      count++;
      log('INFO', `Seeded: "${doc.title}"`);
    } else {
      log('WARN', `Failed to seed: "${doc.title}"`);
    }
  }
  log('INFO', `Seed complete: ${count}/${seedDocs.length} entries added`);
  return count;
}
