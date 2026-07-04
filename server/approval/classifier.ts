import {
  ClassificationRequest, ClassificationResult,
  DecisionLevel, RiskLevel, DecisionCategory,
  DECISION_CATEGORIES,
} from './types';

const CRITICAL_ACTION_PATTERNS = [
  /delete\s+(all|entire|full|complete)\s+(database|db|table|collection|production)/i,
  /drop\s+(table|database|collection|schema)/i,
  /truncate\s+(table|database)/i,
  /shut\s*down|kill\s+(all|process|server)/i,
  /change\s+pricing|modify\s+price/i,
  /sign\s+(contract|agreement|deal|nda)/i,
  /accept\s+(terms|tos|terms\s+of\s+service)/i,
  /spend\s+\$?[5-9]\d{2,}|spend\s+\$?\d{4,}/i,
  /delete\s+user|remove\s+account|terminate\s+customer/i,
  /grant\s+(admin|root|superuser|full\s+access)/i,
  /export\s+(all|full|entire)\s+(customer|user|data)/i,
  /bypass\s+(security|encryption|policy|approval)/i,
  /deploy\s+to\s+production/i,
  /change\s+p(\wa)?ssword|reset\s+master/i,
  /modify\s+permission|change\s+role/i,
  /unpause\s+(all|agent|system)/i,
];

const HIGH_RISK_PATTERNS = [
  /spend\s+\$?[1-4]\d{2}/i,
  /refund|credit|coupon|discount/i,
  /delete|remove|archive/i,
  /deploy|release|push\s+(to|live)/i,
  /change\s+(config|setting|parameter|feature\s+flag)/i,
  /publish|post\s+(on|to)\s+(social|blog|site)/i,
  /schedule\s+(campaign|email|push)/i,
  /modify\s+(template|workflow|automation)/i,
  /pause|stop|disable/i,
  /create\s+(account|user|admin|integration|webhook)/i,
  /update\s+(sla|policy|terms)/i,
  /reset|regen(erate)?/i,
  /migrate|transfer|move/i,
  /increase\s+(budget|limit|quota|spend)/i,
  /enable\s+(feature|flag|access|integration)/i,
];

const L1_AUTO_PATTERNS = [
  /reply\s+(to|with)\s+(thanks|ok|got\s+it|will\s+do)/i,
  /send\s+(receipt|confirmation|acknowledgement)/i,
  /read|view|fetch|list|get/i,
  /log|record|track|monitor/i,
  /cache|store\s+(temp|temporary|intermediate)/i,
  /format|clean|normalize|validate/i,
  /generate\s+(draft|report|summary|preview)/i,
  /check|verify|test|audit/i,
  /sort|filter|paginate|search/i,
  /retry|reconnect|refresh/i,
];

const SOP_AUTO_KEYWORDS = [
  'template', 'pre-approved', 'sop:', 'standard procedure',
  'routine', 'scheduled', 'automated backup',
];

export function classifyDecision(req: ClassificationRequest): ClassificationResult {
  const action = req.action.toLowerCase();
  const amount = req.amount ?? 0;
  const hasSOP = req.hasPreApprovedSOP ?? false;
  const reversible = req.isReversible ?? true;
  const businessHours = req.isDuringBusinessHours ?? true;

  const criticalMatch = CRITICAL_ACTION_PATTERNS.some(p => p.test(req.action));
  const highMatch = HIGH_RISK_PATTERNS.some(p => p.test(req.action));
  const autoMatch = L1_AUTO_PATTERNS.some(p => p.test(req.action));
  const sopMatch = SOP_AUTO_KEYWORDS.some(k => action.includes(k));
  const isSecurity = req.contextFlags?.securityAction ?? false;
  const isLegal = req.contextFlags?.legalImpact ?? false;
  const isCustomerFacing = req.contextFlags?.customerFacing ?? false;

  let level: DecisionLevel;
  let riskLevel: RiskLevel;
  let riskScore: number;
  let reason = '';
  let confidence = 95;

  if (criticalMatch) {
    level = 'L3';
    riskLevel = 'critical';
    riskScore = 95 + Math.min(Math.floor(amount / 1000), 5);
    reason = 'Action matches critical-risk pattern — requires founder. Never auto.';
    confidence = 99;
  } else if (isLegal) {
    level = 'L3';
    riskLevel = 'critical';
    riskScore = 95;
    reason = 'Legal impact detected — founder must decide. Never auto.';
    confidence = 99;
  } else if (isSecurity && reversible === false) {
    level = 'L3';
    riskLevel = 'critical';
    riskScore = 98;
    reason = 'Non-reversible security action — founder must authorize.';
    confidence = 99;
  } else if (amount >= 500) {
    level = 'L3';
    riskLevel = 'critical';
    riskScore = Math.min(85 + Math.floor(amount / 500), 99);
    reason = `Amount $${amount} exceeds L2 threshold ($500). Founder must decide.`;
    confidence = 99;
  } else if (highMatch) {
    level = 'L2';
    riskLevel = amount >= 100 ? 'high' : 'medium';
    riskScore = amount >= 100 ? 70 + Math.min(Math.floor(amount / 50), 20) : 45 + Math.min(Math.floor(amount / 10), 20);
    reason = 'High-risk pattern detected — founder approval required.';
    confidence = 92;
  } else if (amount >= 100) {
    level = 'L2';
    riskLevel = 'medium';
    riskScore = 50 + Math.min(Math.floor(amount / 20), 25);
    reason = `Financial impact $${amount} exceeds auto-approval threshold ($100).`;
    confidence = 90;
  } else if (isCustomerFacing && !sopMatch) {
    level = 'L2';
    riskLevel = 'medium';
    riskScore = 40;
    reason = 'Customer-facing action without SOP template — review recommended.';
    confidence = 85;
  } else if (sopMatch || hasSOP) {
    level = 'L1';
    riskLevel = 'low';
    riskScore = 5;
    reason = 'Matches pre-approved SOP pattern — safe to auto-execute.';
    confidence = 98;
  } else if (autoMatch && reversible && amount === 0) {
    level = 'L1';
    riskLevel = 'low';
    riskScore = 5;
    reason = 'Low-risk read-only or template-backed action — auto-approved.';
    confidence = 97;
  } else {
    level = 'L1';
    riskLevel = 'low';
    riskScore = 10;
    reason = 'No risk patterns detected, no financial impact — auto-approved.';
    confidence = 90;
  }

  if (level === 'L2' && !businessHours) {
    riskScore = Math.min(riskScore + 10, 99);
    reason += ' [Escalated: after-hours action increases risk]';
  }

  if (level === 'L2' && !reversible) {
    riskScore = Math.min(riskScore + 15, 99);
    reason += ' [Non-reversible action increases urgency]';
  }

  const requiresApproval = level === 'L2' || level === 'L3';

  return {
    level,
    reason,
    riskLevel,
    riskScore,
    decisionCategory: req.category ?? inferCategory(req.action),
    confidence,
    requiresApproval,
    amount,
  };
}

function inferCategory(action: string): DecisionCategory {
  const lower = action.toLowerCase();
  if (/\b(spend|budget|cost|price|pay|charge|purchase|buy|subscription)\b/i.test(lower)) return 'spending';
  if (/\b(deploy|release|push|rollout|ship|publish)\b/i.test(lower)) return 'deployment';
  if (/\b(reply|respond|email|message|contact|customer|cancel|refund)\b/i.test(lower)) return 'customer-comm';
  if (/\b(read|fetch|query|select|export|access|download|view)\b/i.test(lower)) return 'data-access';
  if (/\b(configure|setting|change|update|modify|edit|set)\b/i.test(lower)) return 'configuration';
  if (/\b(security|breach|incident|block|quarantine|isolate|contain)\b/i.test(lower)) return 'security-action';
  if (/\b(campaign|ad|promote|boost|sponsor)\b/i.test(lower)) return 'marketing-campaign';
  if (/\b(post|write|content|blog|article|social)\b/i.test(lower)) return 'content-publish';
  if (/\b(pause|resume|kill|restart|create\s+agent|delete\s+agent)\b/i.test(lower)) return 'agent-control';
  if (/\b(migrate|upgrade|downgrade|install|remove\s+system|restart\s+system)\b/i.test(lower)) return 'system-change';
  if (/\b(contract|legal|agree|compliance|regulatory|audit)\b/i.test(lower)) return 'legal';
  return 'other';
}
