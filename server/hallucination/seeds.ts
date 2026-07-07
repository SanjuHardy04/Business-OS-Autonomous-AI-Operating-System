import type { HallucinationConfig } from './types';

export const DEFAULT_SEED_CONFIG: HallucinationConfig = {
  enabled: true,
  confidenceThreshold: { pass: 0.90, passWithWarning: 0.70, flag: 0.50, block: 0.00 },
  weights: { intentRisk: 0.10, ragSupport: 0.25, multiModelAgreement: 0.25, evidenceRate: 0.25, claimSpecificity: 0.10, policyCompliance: 0.05 },
  riskThresholds: { low: 3, medium: 6, high: 8, critical: 10 },
  perAgentOverrides: {},
  autoTuneEnabled: true,
  maxAutoTuneAdjustment: 0.20,
  feedbackWindowDays: 30,
  founderOverrideAlert: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export const SEED_AGENT_RISK_PROFILES: Record<string, { riskMultiplier: number; note: string }> = {
  'customer-support-ai': { riskMultiplier: 1.5, note: 'Customer-facing replies need extra scrutiny' },
  'sales-ai': { riskMultiplier: 1.3, note: 'Sales proposals affect revenue' },
  'content-ai': { riskMultiplier: 1.2, note: 'Published content affects brand reputation' },
  'marketing-ai': { riskMultiplier: 1.2, note: 'Ad copy and campaigns are public-facing' },
  'reputation-ai': { riskMultiplier: 0.5, note: 'Reputation reports cite sources naturally' },
  'legal-ai': { riskMultiplier: 1.5, note: 'Legal advice has liability implications' },
  'ceo-ai': { riskMultiplier: 1.3, note: 'Strategic advice informs critical decisions' },
  'engineering-ai': { riskMultiplier: 0.7, note: 'Code should cite API docs' },
};
