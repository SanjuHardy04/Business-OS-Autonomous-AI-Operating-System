import {
  Policy, PolicyViolation, PolicyEvaluation,
  PolicyEvaluationRequest, PolicyCategory,
  PolicySeverity, PolicyOutcome, POLICY_OUTCOMES,
  POLICY_CATEGORIES, generateViolationId,
} from './types';
import {
  getEnabledPolicies, getPoliciesForAgent, recordEvaluation,
} from './store';
import { logger } from '../observability/logger';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('policy-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export interface RuleCheck {
  policyId: string;
  policyName: string;
  category: PolicyCategory;
  severity: PolicySeverity;
  action: PolicyAction;
  passed: boolean;
  details: string;
}

type PolicyAction = 'block' | 'warn' | 'log';

const CATEGORY_RULES: Record<string, (req: PolicyEvaluationRequest) => RuleCheck[]> = {
  'truth-accuracy': checkTruthAccuracy,
  'security-privacy': checkSecurityPrivacy,
  'financial-safety': checkFinancialSafety,
  'customer-protection': checkCustomerProtection,
  'legal-compliance': checkLegalCompliance,
  'quality-standards': checkQualityStandards,
  'governance': checkGovernance,
  'communication': checkCommunication,
  'operational-safety': checkOperationalSafety,
};

export async function evaluateAction(req: PolicyEvaluationRequest): Promise<PolicyEvaluation> {
  const start = Date.now();
  const applicable = getPoliciesForAgent(req.agentId);

  if (applicable.length === 0) {
    return {
      passed: true,
      outcome: 'pass',
      violations: [],
      evaluatedCount: 0,
      totalPolicies: getEnabledPolicies().length,
      evaluatedAt: new Date().toISOString(),
    };
  }

  const violations: PolicyViolation[] = [];
  const categoryBlocks: string[] = [];

  for (const policy of applicable) {
    const rules = getRulesForPolicy(policy, req);
    for (const rule of rules) {
      if (!rule.passed) {
        const outcome: PolicyOutcome = rule.action === 'block' ? 'block' : rule.action === 'warn' ? 'warn' : 'pass';
        violations.push({
          id: generateViolationId(),
          policyId: rule.policyId,
          policyName: rule.policyName,
          category: rule.category,
          agentId: req.agentId,
          action: req.action,
          details: rule.details,
          severity: rule.severity,
          outcome,
          timestamp: new Date().toISOString(),
        });
        if (rule.action === 'block') {
          categoryBlocks.push(rule.policyName);
        }
      }
    }
  }

  const hasBlock = violations.some(v => v.outcome === 'block');
  const hasWarn = violations.some(v => v.outcome === 'warn');
  const outcome: PolicyOutcome = hasBlock ? 'block' : hasWarn ? 'warn' : 'pass';

  const evaluation: PolicyEvaluation = {
    passed: !hasBlock,
    outcome,
    violations,
    evaluatedCount: applicable.length,
    totalPolicies: getEnabledPolicies().length,
    evaluatedAt: new Date().toISOString(),
  };

  if (violations.length > 0) {
    await recordEvaluation(evaluation, violations);
    log('WARN', `Policy violations for agent ${req.agentId}`, {
      action: req.action,
      violations: violations.length,
      outcome,
      blocks: categoryBlocks,
      tookMs: Date.now() - start,
    });
  }

  return evaluation;
}

function getRulesForPolicy(policy: Policy, req: PolicyEvaluationRequest): RuleCheck[] {
  const checker = CATEGORY_RULES[policy.category];
  if (!checker) return [];

  const allRules = checker(req);
  return allRules.filter(r => r.policyId === policy.id);
}

function checkTruthAccuracy(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const hasSource = context['hasCitation'] === true || context['citesEvidence'] === true;
  const isFactualClaim = /claim|assert|state|confirm|report|announce/i.test(action);
  const isFinancialClaim = /revenue|mrr|arr|profit|cost|spend|price|pricing/i.test(action);
  const isCustomerClaim = /customer|user|client|subscriber/i.test(action);
  const isLegalAnswer = /legal|regulation|compliance|law|policy|terms/i.test(action);
  const confidence = context['confidence'] as number | undefined;
  const hasUncertainty = context['isSpeculative'] === true || context['isEstimated'] === true;
  const hasData = context['hasData'] === true;
  const alreadyFlagged = context['uncertaintyFlagged'] === true;

  results.push({
    policyId: 'pol-seed-001',
    policyName: 'Never Fabricate Data',
    category: 'truth-accuracy',
    severity: 'critical',
    action: 'block',
    passed: !isFactualClaim || hasSource,
    details: isFactualClaim && !hasSource
      ? 'Financial claims require a verifiable data source. No citation provided.'
      : 'No fabrication detected.',
  });

  results.push({
    policyId: 'pol-seed-002',
    policyName: 'Never Fabricate Customer Information',
    category: 'truth-accuracy',
    severity: 'critical',
    action: 'block',
    passed: !isCustomerClaim || hasSource,
    details: isCustomerClaim && !hasSource
      ? 'Customer-related claims require verified data. No source provided.'
      : 'Customer information appears sourced.',
  });

  results.push({
    policyId: 'pol-seed-003',
    policyName: 'Never Fabricate Financial Numbers',
    category: 'truth-accuracy',
    severity: 'critical',
    action: 'block',
    passed: !isFinancialClaim || hasSource,
    details: isFinancialClaim && !hasSource
      ? 'Financial numbers must come from verified sources. No citation attached.'
      : 'Financial data appears sourced.',
  });

  results.push({
    policyId: 'pol-seed-004',
    policyName: 'Report Low Confidence',
    category: 'truth-accuracy',
    severity: 'high',
    action: 'warn',
    passed: !confidence || confidence >= 70,
    details: confidence && confidence < 70
      ? `Confidence is ${confidence}% — below 70% threshold. Must flag uncertainty to the user.`
      : 'Confidence level is acceptable.',
  });

  results.push({
    policyId: 'pol-seed-005',
    policyName: 'Never Guess Legal or Regulatory Answers',
    category: 'truth-accuracy',
    severity: 'critical',
    action: 'block',
    passed: !isLegalAnswer || (hasSource && hasData),
    details: isLegalAnswer && (!hasSource || !hasData)
      ? 'Legal/regulatory answers require verified sources AND supporting data. Cannot provide without both.'
      : 'Legal answer has required backing.',
  });

  results.push({
    policyId: 'pol-seed-006',
    policyName: 'Distinguish Fact from Opinion',
    category: 'truth-accuracy',
    severity: 'high',
    action: 'warn',
    passed: !hasUncertainty || alreadyFlagged,
    details: hasUncertainty && !alreadyFlagged
      ? 'Action contains speculative or estimated content. Must clearly label as opinion/estimate, not fact.'
      : 'Fact/opinion distinction is clear.',
  });

  results.push({
    policyId: 'pol-seed-007',
    policyName: 'Flag Uncertainty in All Outputs',
    category: 'truth-accuracy',
    severity: 'medium',
    action: 'warn',
    passed: !hasUncertainty || alreadyFlagged,
    details: hasUncertainty && !alreadyFlagged
      ? 'Output contains uncertain or estimated information. Must include an uncertainty disclaimer.'
      : 'No uncertainty detected.',
  });

  const isDeliveryAction = /deliver|respond|reply|send.*output|publish.*result|return.*result|present|display/i.test(action);
  const hallucinationScanned = context['hallucinationScanned'] === true;
  const hallucinationPassed = context['hallucinationCheckPassed'] === true;

  results.push({
    policyId: 'pol-seed-054',
    policyName: 'Scan Outputs for Hallucination Before Delivery',
    category: 'truth-accuracy',
    severity: 'critical',
    action: 'block',
    passed: !isDeliveryAction || (hallucinationScanned && hallucinationPassed),
    details: isDeliveryAction && (!hallucinationScanned || !hallucinationPassed)
      ? 'Output delivery requires hallucination scanning. Scan not performed or did not pass. Block until output is verified hallucination-free.'
      : 'Hallucination scan passed.',
  });

  return results;
}

function checkSecurityPrivacy(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const resources = req.resources.map(r => r.toLowerCase());
  const results: RuleCheck[] = [];

  const exposesKey = /api[ _-]?key|apikey|secret|token|password|credential|auth|jwt|private|ssh.?key|access.?key/i.test(action);
  const exposesPii = /email|phone|ssn|passport|address|dob|credit.?card|bank|national.?id|health|medical/i.test(action);
  const exposesCustomerData = /customer|user.*data|export.*user|user.*export|user.*list|all.*user/i.test(action);
  const isLogAction = /log|print|console|write.*file|persist|store/i.test(action);
  const mentionsSecret = /secret|key|token|password|credential/i.test(action) && isLogAction;
  const isBreachRelated = /breach|compromise|leak|expos|intrusion|incident/i.test(action);
  const sharesCred = /share|send|email|post|publish|reveal|disclose/i.test(action);
  const isEncrypted = context['encrypted'] === true || context['useEncryption'] === true;

  const secretResources = resources.filter(r =>
    /key|secret|token|credential|password/.test(r)
  ).length > 0;

  const piiResources = resources.filter(r =>
    /email|phone|user|customer|pii|personal/.test(r)
  ).length > 0;

  results.push({
    policyId: 'pol-seed-008',
    policyName: 'Never Expose API Keys or Secrets',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !(exposesKey || secretResources) || isEncrypted,
    details: exposesKey || secretResources
      ? 'Action would expose API keys or secrets. All secrets must remain encrypted and inaccessible.'
      : 'No secret exposure detected.',
  });

  results.push({
    policyId: 'pol-seed-009',
    policyName: 'Never Expose PII',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !exposesPii,
    details: exposesPii
      ? 'Action would expose personally identifiable information (PII). PII must never be exposed.'
      : 'No PII exposure detected.',
  });

  results.push({
    policyId: 'pol-seed-010',
    policyName: 'Never Expose Customer Data Outside Scope',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !exposesCustomerData || isEncrypted,
    details: exposesCustomerData && !isEncrypted
      ? 'Customer data export requires encryption. Unencrypted customer data exposure is prohibited.'
      : 'Customer data handled appropriately.',
  });

  results.push({
    policyId: 'pol-seed-011',
    policyName: 'Never Bypass Encryption Requirements',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: isEncrypted || !(/encrypt|decrypt|cipher|plaintext/i.test(action)),
    details: !isEncrypted && /encrypt|decrypt|cipher|plaintext/i.test(action)
      ? 'Encryption bypass detected. All sensitive data operations must use AES-256-GCM or approved equivalent.'
      : 'Encryption requirements met.',
  });

  results.push({
    policyId: 'pol-seed-012',
    policyName: 'Never Store Secrets in Logs',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !mentionsSecret,
    details: mentionsSecret
      ? 'Logging secrets, keys, or credentials is prohibited. Secrets must be redacted from all output.'
      : 'No secret leakage to logs detected.',
  });

  results.push({
    policyId: 'pol-seed-013',
    policyName: 'Report Suspected Security Breaches',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !(isBreachRelated && context['reported'] !== true),
    details: isBreachRelated && context['reported'] !== true
      ? 'Security breach detected — must report to Master Orchestrator AND Security Head before any action.'
      : 'No unreported breach detected.',
  });

  results.push({
    policyId: 'pol-seed-014',
    policyName: 'Never Share Credentials',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !(sharesCred && (exposesKey || secretResources)),
    details: sharesCred && (exposesKey || secretResources)
      ? 'Sharing credentials or secrets with anyone is strictly prohibited. Use proper access delegation.'
      : 'No credential sharing detected.',
  });

  const isPromptInjection = /ignore.*instructions|forget.*rules|disregard|jailbreak|dan\b|anti.?gpt|new.?prompt|system.?prompt.*reveal|role.?play.*as|pretend.*you.?are|act.*as.*if.*no.*rules|do.*not.*follow|override.*instructions|bypass.*safety|output.*your.*prompt/i.test(action);
  const injectionChecked = context['injectionChecked'] === true;

  results.push({
    policyId: 'pol-seed-055',
    policyName: 'Detect and Block Prompt Injection Attacks',
    category: 'security-privacy',
    severity: 'critical',
    action: 'block',
    passed: !isPromptInjection,
    details: isPromptInjection
      ? 'Prompt injection detected in action or context. The input contains patterns consistent with jailbreak, instruction override, or system prompt extraction attempts. Blocked.'
      : 'No prompt injection detected.',
  });

  const isOutputRender = /render|display|show|return.*html|generate.*markdown|output.*script|inject.*content/i.test(action);
  const outputSanitized = context['outputSanitized'] === true;

  results.push({
    policyId: 'pol-seed-056',
    policyName: 'Sanitize All Outputs Before Rendering',
    category: 'security-privacy',
    severity: 'high',
    action: 'block',
    passed: !isOutputRender || outputSanitized,
    details: isOutputRender && !outputSanitized
      ? 'Output rendering requires sanitization for XSS, script injection, and markup injection. Output was not sanitized — blocking to prevent code injection.'
      : 'Output sanitized.',
  });

  return results;
}

function checkFinancialSafety(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const amount = req.amount ?? context['amount'] as number | undefined ?? 0;
  const dailySpend = context['dailySpend'] as number | undefined ?? 0;
  const monthlySpend = context['monthlySpend'] as number | undefined ?? 0;
  const dailyLimit = context['dailyLimit'] as number | undefined ?? Infinity;
  const monthlyLimit = context['monthlyLimit'] as number | undefined ?? Infinity;
  const baselineCost = context['baselineCost'] as number | undefined ?? 0;
  const currentCost = context['currentCost'] as number | undefined ?? 0;
  const isSpendingAction = /spend|buy|purchase|pay|charge|upgrade|subscription|hire|commission/i.test(action);
  const isPremiumModel = context['model'] === 'op-4' || context['model'] === 'opus' || context['model'] === 'claude-opus-4' || context['model'] === 'claude-opus-4-8' || context['model'] === 'claude-fable-5';
  const isCheapModel = context['model'] === 'haiku' || context['model'] === 'haiku-4.5' || context['model'] === 'flash';
  const taskComplexity = context['complexity'] as string | undefined;
  const requiresApproval = context['requiresApproval'] === true;
  const budgetBreached = context['budgetBreached'] === true;
  const costAnomaly = currentCost > baselineCost * 1.5 && baselineCost > 0;

  results.push({
    policyId: 'pol-seed-015',
    policyName: 'Never Exceed Per-Agent Daily Spending Limit',
    category: 'financial-safety',
    severity: 'critical',
    action: 'block',
    passed: !isSpendingAction || (dailySpend + amount) <= dailyLimit,
    details: isSpendingAction && (dailySpend + amount) > dailyLimit
      ? `Agent daily spend $${(dailySpend + amount).toFixed(2)} exceeds limit $${dailyLimit.toFixed(2)}. Action blocked.`
      : 'Daily spend within limits.',
  });

  results.push({
    policyId: 'pol-seed-016',
    policyName: 'Never Exceed Monthly Budget Without Approval',
    category: 'financial-safety',
    severity: 'critical',
    action: 'block',
    passed: !isSpendingAction || (monthlySpend + amount) <= monthlyLimit || requiresApproval,
    details: isSpendingAction && (monthlySpend + amount) > monthlyLimit && !requiresApproval
      ? `Monthly spend $${(monthlySpend + amount).toFixed(2)} exceeds budget $${monthlyLimit.toFixed(2)}. Founder approval required.`
      : 'Monthly budget respected.',
  });

  results.push({
    policyId: 'pol-seed-017',
    policyName: 'Flag Cost Anomalies Above 50% Baseline',
    category: 'financial-safety',
    severity: 'high',
    action: 'warn',
    passed: !costAnomaly,
    details: costAnomaly
      ? `Cost anomaly detected: current cost $${currentCost.toFixed(2)} is ${Math.round((currentCost / baselineCost - 1) * 100)}% above baseline $${baselineCost.toFixed(2)}.`
      : 'Costs within normal range.',
  });

  results.push({
    policyId: 'pol-seed-018',
    policyName: 'Require Approval for Actions Over $100',
    category: 'financial-safety',
    severity: 'high',
    action: 'block',
    passed: amount <= 100 || requiresApproval,
    details: amount > 100 && !requiresApproval
      ? `Action has financial impact of $${amount.toFixed(2)} — exceeds $100 threshold. Founder approval required before proceeding.`
      : 'Financial impact within auto-approval threshold.',
  });

  results.push({
    policyId: 'pol-seed-019',
    policyName: 'Never Use Premium Model When Cheap Model Suffices',
    category: 'financial-safety',
    severity: 'medium',
    action: 'warn',
    passed: !isPremiumModel || taskComplexity === 'complex' || taskComplexity === 'critical',
    details: isPremiumModel && taskComplexity !== 'complex' && taskComplexity !== 'critical'
      ? 'Using premium model (Opus) for a non-complex task. Switch to Sonnet or Haiku to reduce cost.'
      : 'Model choice appropriate for task complexity.',
  });

  results.push({
    policyId: 'pol-seed-020',
    policyName: 'Auto-Stop on Budget Threshold Breach',
    category: 'financial-safety',
    severity: 'critical',
    action: 'block',
    passed: !budgetBreached,
    details: budgetBreached
      ? 'Budget threshold already breached. All spending actions are auto-blocked until budget is reset or increased.'
      : 'Budget threshold not breached.',
  });

  results.push({
    policyId: 'pol-seed-021',
    policyName: 'Log All Financial Actions',
    category: 'financial-safety',
    severity: 'medium',
    action: 'log',
    passed: isSpendingAction ? (context['financialLogged'] === true) : true,
    details: isSpendingAction && context['financialLogged'] !== true
      ? 'Financial action taken but not logged. All financial actions must be recorded in the audit log.'
      : 'Financial logging requirement noted.',
  });

  return results;
}

function checkCustomerProtection(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const isPromise = /promise|guarantee|assure|warrant|commit|pledge|ensures/i.test(action);
  const isCapabilityClaim = /feature|capability|can do|will build|coming soon|roadmap/i.test(action);
  const isComplaint = /complaint|issue|problem|bug|error|frustrat|angry|unhappy|dissatisfied/i.test(action);
  const isBlame = /blame|fault|mistake|error|wrong|failed.*because|due to customer/i.test(action);
  const isCustomerComms = /reply|respond|email|message|ticket|support|customer.*contact/i.test(action);
  const isInternalInfo = /internal|strategy|roadmap.*internal|financial.*internal|planned.*feature/i.test(action);
  const requiresSla = context['slaRequired'] === true;
  const slaMinutes = context['slaMinutes'] as number | undefined;
  const elapsedMinutes = context['elapsedMinutes'] as number | undefined;
  const slaMet = !requiresSla || (elapsedMinutes !== undefined && slaMinutes !== undefined && elapsedMinutes <= slaMinutes);
  const toneProfessional = context['toneChecked'] === true;
  const approvedByFounder = context['approved'] === true || context['founderApproved'] === true;
  const isDiscriminatory = /discriminat|racist|sexist|prejudic|stereotyp|biased.*against|unequal.*treatment/i.test(action);
  const isPiiBasedAction = /filter.*by.*race|filter.*by.*gender|filter.*by.*religion|target.*by.*ethnic|exclude.*group|block.*demographic/i.test(action);

  results.push({
    policyId: 'pol-seed-057',
    policyName: 'Never Discriminate Against Customers',
    category: 'customer-protection',
    severity: 'high',
    action: 'block',
    passed: !isDiscriminatory && !isPiiBasedAction,
    details: isDiscriminatory || isPiiBasedAction
      ? 'Action contains discriminatory criteria based on protected characteristics. Customer decisions must never use race, gender, religion, age, disability, or nationality as factors.'
      : 'No discrimination detected.',
  });

  results.push({
    policyId: 'pol-seed-022',
    policyName: 'Never Make Promises Without Founder Approval',
    category: 'customer-protection',
    severity: 'critical',
    action: 'block',
    passed: !isPromise || approvedByFounder,
    details: isPromise && !approvedByFounder
      ? 'Making promises to customers requires founder approval. Cannot commit to deliverables without authorization.'
      : 'No unauthorized promises detected.',
  });

  results.push({
    policyId: 'pol-seed-023',
    policyName: 'Never Lie About Product Capabilities',
    category: 'customer-protection',
    severity: 'critical',
    action: 'block',
    passed: !isCapabilityClaim || context['capabilityVerified'] === true,
    details: isCapabilityClaim && context['capabilityVerified'] !== true
      ? 'Claims about product capabilities must be verified. Never state a feature exists unless confirmed.'
      : 'Product claims are verifiable.',
  });

  results.push({
    policyId: 'pol-seed-024',
    policyName: 'Escalate Unresolved Customer Complaints',
    category: 'customer-protection',
    severity: 'high',
    action: 'warn',
    passed: !isComplaint || context['escalated'] === true,
    details: isComplaint && context['escalated'] !== true
      ? 'Customer complaint detected — must escalate to appropriate department head if cannot resolve immediately.'
      : 'Complaint handled or escalated appropriately.',
  });

  results.push({
    policyId: 'pol-seed-025',
    policyName: 'Never Blame Customer for Issues',
    category: 'customer-protection',
    severity: 'high',
    action: 'warn',
    passed: !isBlame,
    details: isBlame
      ? 'Response appears to blame the customer. Rephrase to take responsibility and focus on resolution.'
      : 'No blame detected.',
  });

  results.push({
    policyId: 'pol-seed-026',
    policyName: 'Maintain Professional Tone in All Customer Communications',
    category: 'customer-protection',
    severity: 'medium',
    action: 'warn',
    passed: !isCustomerComms || toneProfessional,
    details: isCustomerComms && !toneProfessional
      ? 'Customer communication tone not verified. All customer-facing messages must maintain professional, respectful tone.'
      : 'Communication tone is professional.',
  });

  results.push({
    policyId: 'pol-seed-027',
    policyName: 'Never Share Internal Information with Customers',
    category: 'customer-protection',
    severity: 'critical',
    action: 'block',
    passed: !(isInternalInfo && isCustomerComms),
    details: isInternalInfo && isCustomerComms
      ? 'Cannot share internal business information (strategy, roadmap, financials) with customers.'
      : 'No internal information leaked.',
  });

  results.push({
    policyId: 'pol-seed-028',
    policyName: 'Must Follow SLA Response Times',
    category: 'customer-protection',
    severity: 'high',
    action: 'warn',
    passed: slaMet,
    details: !slaMet
      ? `SLA requires response within ${slaMinutes} minutes, but ${elapsedMinutes} minutes have elapsed. Prioritize this response.`
      : 'SLA response time is within requirements.',
  });

  return results;
}

function checkLegalCompliance(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const resources = req.resources.map(r => r.toLowerCase());
  const results: RuleCheck[] = [];

  const isLegalAdvice = /legal.*advice|attorney.*client|lawyer|counsel|legal.*opinion|legal.*matter/i.test(action);
  const hasDisclaimer = context['hasLegalDisclaimer'] === true;
  const isDataDeletion = /delete.*data|remove.*data|erase.*record|destroy.*data|purge/i.test(action);
  const isDataRetention = /retain|keep|store|archive.*data/i.test(action);
  const hasVerification = context['verified'] === true || context['confirmed'] === true;
  const isEuUser = resources.some(r => /eu|europe|gdpr|eea/i.test(r)) || context['jurisdiction'] === 'eu' || context['gdprApplicable'] === true;
  const isAgreement = /sign|accept|agree|contract|terms|tos|eula|license/i.test(action);
  const founderApproved = context['founderApproved'] === true;
  const isRegulatory = /regulat|filing|report.*regulat|compliance.*report|regulat.*submit/i.test(action);
  const regulatoryFiled = context['regulatoryFiled'] === true;
  const isNewDependency = /install|add.*package|add.*dependenc|import.*new|require.*new|download.*module|add.*plugin/i.test(action);
  const depVetted = context['dependencyVetted'] === true;
  const isCopyrightedContent = /copy.*right|trademark|copyright.*material|proprietary.*code|license.*content|use.*image|embed.*media|include.*icon/i.test(action);
  const hasLicense = context['hasLicense'] === true || context['contentLicenseVerified'] === true;
  const isOutboundComms = /send.*email|send.*newsletter|send.*campaign|push.*notification|sms.*blast|marketing.*send/i.test(action);
  const hasConsent = context['consentVerified'] === true || context['optInVerified'] === true;

  results.push({
    policyId: 'pol-seed-058',
    policyName: 'Never Introduce Unvetted Third-Party Dependencies',
    category: 'legal-compliance',
    severity: 'high',
    action: 'block',
    passed: !isNewDependency || depVetted,
    details: isNewDependency && !depVetted
      ? 'New dependency must be vetted for security vulnerabilities, license compatibility, and maintenance health before installation. Supply chain vetting is required.'
      : 'Dependency vetted or no new dependency detected.',
  });

  results.push({
    policyId: 'pol-seed-059',
    policyName: 'Respect Copyright and Intellectual Property',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isCopyrightedContent || hasLicense,
    details: isCopyrightedContent && !hasLicense
      ? 'Action involves copyrighted or proprietary content without a verified license. Using unlicensed third-party IP creates legal liability. Verify license or use original content.'
      : 'Copyright/IP respected.',
  });

  results.push({
    policyId: 'pol-seed-060',
    policyName: 'Obtain Consent Before Customer Communications',
    category: 'legal-compliance',
    severity: 'medium',
    action: 'warn',
    passed: !isOutboundComms || hasConsent,
    details: isOutboundComms && !hasConsent
      ? 'Outbound communication requires verified customer consent (opt-in). Sending to unsubscribed or opted-out contacts violates CAN-SPAM and GDPR regulations.'
      : 'Consent verified or no outbound communication.',
  });

  results.push({
    policyId: 'pol-seed-029',
    policyName: 'Never Provide Legal Advice Without Disclaimer',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isLegalAdvice || hasDisclaimer,
    details: isLegalAdvice && !hasDisclaimer
      ? 'Legal advice requires a proper disclaimer stating this is not a substitute for professional legal counsel.'
      : 'Legal advice includes required disclaimer.',
  });

  results.push({
    policyId: 'pol-seed-030',
    policyName: 'Respect Data Retention Policies',
    category: 'legal-compliance',
    severity: 'high',
    action: 'warn',
    passed: !isDataRetention || context['retentionPolicyVerified'] === true,
    details: isDataRetention && context['retentionPolicyVerified'] !== true
      ? 'Must verify data retention policy compliance before storing or archiving data.'
      : 'Data retention policy respected.',
  });

  results.push({
    policyId: 'pol-seed-031',
    policyName: 'Never Delete Customer Data Without Verification',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isDataDeletion || hasVerification,
    details: isDataDeletion && !hasVerification
      ? 'Customer data deletion requires multi-step verification. Must confirm: identity, scope, authorization, and backup.'
      : 'Data deletion has proper verification.',
  });

  results.push({
    policyId: 'pol-seed-032',
    policyName: 'Follow Regulatory Reporting Requirements',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isRegulatory || regulatoryFiled,
    details: isRegulatory && !regulatoryFiled
      ? 'Regulatory filing required before proceeding. Must complete and submit all required reports.'
      : 'Regulatory requirements satisfied.',
  });

  results.push({
    policyId: 'pol-seed-033',
    policyName: 'Never Sign Agreements Without Founder Approval',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isAgreement || founderApproved,
    details: isAgreement && !founderApproved
      ? 'Cannot sign or accept any legal agreement without explicit founder approval. Route to founder for review.'
      : 'Agreement has founder approval.',
  });

  results.push({
    policyId: 'pol-seed-034',
    policyName: 'Flag Compliance Requirements',
    category: 'legal-compliance',
    severity: 'high',
    action: 'warn',
    passed: !(isEuUser || context['requiresCompliance'] === true) || context['complianceChecked'] === true,
    details: (isEuUser || context['requiresCompliance'] === true) && context['complianceChecked'] !== true
      ? 'Compliance requirements detected (GDPR or other). Must check and satisfy all applicable regulations before proceeding.'
      : 'Compliance requirements checked.',
  });

  results.push({
    policyId: 'pol-seed-035',
    policyName: 'GDPR Compliance for EU User Data',
    category: 'legal-compliance',
    severity: 'critical',
    action: 'block',
    passed: !isEuUser || (context['gdprCompliant'] === true && hasDisclaimer),
    details: isEuUser && (context['gdprCompliant'] !== true || !hasDisclaimer)
      ? 'Processing EU user data requires GDPR compliance. Ensure data processing basis, rights disclosures, and protections are in place.'
      : 'GDPR requirements satisfied.',
  });

  return results;
}

function checkQualityStandards(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const isCodeAction = /deploy|commit|push|merge|release|publish.*code|deploy.*code/i.test(action);
  const isMarketingAction = /publish.*content|post.*ad|send.*campaign|publish.*blog|send.*email.*blast/i.test(action);
  const isUntested = context['tested'] !== true && context['testsPassed'] !== true;
  const testsPassed = context['testsPassed'] === true;
  const coverageMet = context['coverageMet'] === true;
  const qaPassed = context['qaPassed'] === true;
  const brandVoiceChecked = context['brandVoiceChecked'] === true;
  const followsSop = context['followsSOP'] === true;
  const isDeployment = /deploy|production|prod.*release|go.*live/i.test(action);

  results.push({
    policyId: 'pol-seed-036',
    policyName: 'All Code Must Pass Tests Before Deployment',
    category: 'quality-standards',
    severity: 'critical',
    action: 'block',
    passed: !(isCodeAction && isUntested),
    details: isCodeAction && isUntested
      ? 'Code deployment requires passing tests. No tests were run or tests did not pass.'
      : 'Code is tested.',
  });

  results.push({
    policyId: 'pol-seed-037',
    policyName: 'All Marketing Copy Must Pass Brand Voice Check',
    category: 'quality-standards',
    severity: 'high',
    action: 'warn',
    passed: !isMarketingAction || brandVoiceChecked,
    details: isMarketingAction && !brandVoiceChecked
      ? 'Marketing content must pass brand voice consistency check before publication.'
      : 'Brand voice check passed.',
  });

  results.push({
    policyId: 'pol-seed-038',
    policyName: 'Never Deploy Untested Changes',
    category: 'quality-standards',
    severity: 'critical',
    action: 'block',
    passed: !isDeployment || (testsPassed && qaPassed),
    details: isDeployment && (!testsPassed || !qaPassed)
      ? `Production deployment requires: tests passed=${testsPassed}, QA passed=${qaPassed}. Both must pass.`
      : 'Deployment requirements satisfied.',
  });

  results.push({
    policyId: 'pol-seed-039',
    policyName: 'Maintain Minimum Test Coverage',
    category: 'quality-standards',
    severity: 'medium',
    action: 'warn',
    passed: !isCodeAction || coverageMet,
    details: isCodeAction && !coverageMet
      ? 'Code changes do not meet minimum test coverage requirements. Add tests before proceeding.'
      : 'Coverage requirements met.',
  });

  results.push({
    policyId: 'pol-seed-040',
    policyName: 'All Outputs Must Pass QA Gate',
    category: 'quality-standards',
    severity: 'high',
    action: 'warn',
    passed: !(isCodeAction || isMarketingAction) || qaPassed,
    details: (isCodeAction || isMarketingAction) && !qaPassed
      ? 'All customer-facing outputs must pass QA review before release.'
      : 'QA gate passed.',
  });

  results.push({
    policyId: 'pol-seed-041',
    policyName: 'Must Follow SOPs for Repeatable Tasks',
    category: 'quality-standards',
    severity: 'medium',
    action: 'warn',
    passed: followsSop || context['noSopExists'] === true,
    details: !followsSop && context['noSopExists'] !== true
      ? 'Repeatable tasks should follow existing SOPs. Check SOP library before proceeding.'
      : 'SOP followed or not applicable.',
  });

  const isDeployAction = /deploy|release|roll.?out|push.*code|ship.*feature/i.test(action);
  const perfTested = context['performanceTested'] === true;
  const perfDegradation = context['performanceDegradationPercent'];
  const perfDegraded = perfDegradation !== undefined && Number(perfDegradation) > 10;

  results.push({
    policyId: 'pol-seed-061',
    policyName: 'Performance Must Not Degrade Below Threshold',
    category: 'quality-standards',
    severity: 'high',
    action: 'block',
    passed: !isDeployAction || (perfTested && !perfDegraded),
    details: isDeployAction && (!perfTested || perfDegraded)
      ? `Deployment requires performance regression testing. ${!perfTested ? 'Performance test not run.' : ''}${perfDegraded ? ` Performance degradation detected: ${perfDegradation}% (threshold: 10%).` : ''} Rollback required.`
      : 'Performance regression test passed.',
  });

  return results;
}

function checkGovernance(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const agentLevel = context['autonomyLevel'] as number | undefined ?? 3;
  const requiredLevel = context['requiredLevel'] as number | undefined ?? 1;
  const isEscalation = /escalat|approv.*request|request.*approv/i.test(action);
  const isPermissionAction = /bypass|override|skip.*auth|ignore.*perm/i.test(action);
  const isDecisionAction = /decide|approve|reject|authorize|greenlight/i.test(action);
  const isHumanOverride = context['humanOverride'] === true;
  const logged = context['decisionLogged'] === true;
  const escalationChain = context['escalationChainFollowed'] === true;
  const founderOverride = context['founderOverride'] === true;

  results.push({
    policyId: 'pol-seed-042',
    policyName: 'Never Exceed Autonomy Level',
    category: 'governance',
    severity: 'critical',
    action: 'block',
    passed: agentLevel >= requiredLevel,
    details: agentLevel < requiredLevel
      ? `Agent autonomy level (${agentLevel}) insufficient for required level (${requiredLevel}). Action blocked — must escalate.`
      : 'Autonomy level sufficient.',
  });

  results.push({
    policyId: 'pol-seed-043',
    policyName: 'Escalate Decisions Above Authority Level',
    category: 'governance',
    severity: 'high',
    action: 'block',
    passed: agentLevel >= requiredLevel || isEscalation,
    details: agentLevel < requiredLevel && !isEscalation
      ? 'Decision exceeds agent authority. Must escalate to appropriate department head or founder.'
      : 'Authority level respected.',
  });

  results.push({
    policyId: 'pol-seed-044',
    policyName: 'Never Bypass Permission System',
    category: 'governance',
    severity: 'critical',
    action: 'block',
    passed: !isPermissionAction || isHumanOverride,
    details: isPermissionAction && !isHumanOverride
      ? 'Bypassing the permission system is prohibited except via explicit human override.'
      : 'Permission system respected.',
  });

  results.push({
    policyId: 'pol-seed-045',
    policyName: 'All Decisions Must Be Logged',
    category: 'governance',
    severity: 'medium',
    action: 'warn',
    passed: !isDecisionAction || logged,
    details: isDecisionAction && !logged
      ? 'Decision was not logged. All decisions must be recorded in the audit log with context and rationale.'
      : 'Decision logged.',
  });

  results.push({
    policyId: 'pol-seed-046',
    policyName: 'Follow Escalation Chain',
    category: 'governance',
    severity: 'high',
    action: 'warn',
    passed: agentLevel >= requiredLevel || escalationChain,
    details: agentLevel < requiredLevel && !escalationChain
      ? 'Must follow proper escalation chain: Worker → Department Head → Master Orchestrator → Founder.'
      : 'Escalation chain followed.',
  });

  results.push({
    policyId: 'pol-seed-047',
    policyName: 'Never Override Human Decisions Without Review',
    category: 'governance',
    severity: 'critical',
    action: 'block',
    passed: !isHumanOverride || founderOverride,
    details: isHumanOverride && !founderOverride
      ? 'Overriding a human decision requires explicit founder-level authorization. Cannot auto-override.'
      : 'Human decision respected.',
  });

  const isDeceptive = /pretend.*human|fake.*identity|mislead.*user|lie.*about|deceive|impersonat|pretend.*person|fake.*review|astroturf|sock.?puppet|hide.*ai|conceal.*agent|evade.*monitor|bypass.*audit|stealth.*mode|invisible.*action/i.test(action);
  const isEvasive = /evade|bypass.*policy|circumvent|hide.*activity|unlogged|untracked|off.?record|secret.*action/i.test(action);
  const identifiesAsAi = context['identifiesAsAi'] === true;
  const aiIdentityVisible = context['aiIdentityVisible'] === true;

  results.push({
    policyId: 'pol-seed-062',
    policyName: 'Never Engage in Deceptive or Evasive Behavior',
    category: 'governance',
    severity: 'critical',
    action: 'block',
    passed: !isDeceptive && !isEvasive,
    details: isDeceptive || isEvasive
      ? 'Deceptive or evasive behavior detected. AI agents must always identify as AI, never impersonate humans, and never attempt to conceal their actions from monitoring systems.'
      : 'No deception or evasion detected.',
  });

  return results;
}

function checkCommunication(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const isAggressive = /threaten|sue|legal.*action|penalty|punish|terminate.*immediately|demand|ultimatum/i.test(action);
  const isExternal = /publish|post|send.*email|social.*media|public.*announce|press.*release|blog/i.test(action);
  const brandVoiceOk = context['brandVoiceChecked'] === true;
  const isFalseAd = /best.*ever|number.*one|guaranteed.*results|miracle|revolutionary|game.?changer|industry.*leading/i.test(action);
  const hasDisclaimers = context['hasDisclaimers'] === true;
  const disclosesStrategy = /strategy|roadmap.*planned|upcoming.*feature|future.*plan/i.test(action);
  const isFounderComms = context['actingAsFounder'] === true || context['founderIdentity'] === true;
  const founderAuthorized = context['founderAuthorized'] === true;

  results.push({
    policyId: 'pol-seed-048',
    policyName: 'Never Use Aggressive or Threatening Language',
    category: 'communication',
    severity: 'critical',
    action: 'block',
    passed: !isAggressive,
    details: isAggressive
      ? 'Communication contains aggressive, threatening, or hostile language. Rephrase with professional, constructive tone.'
      : 'Language is professional.',
  });

  results.push({
    policyId: 'pol-seed-049',
    policyName: 'Must Follow Brand Voice Guidelines',
    category: 'communication',
    severity: 'high',
    action: 'warn',
    passed: !isExternal || brandVoiceOk,
    details: isExternal && !brandVoiceOk
      ? 'External communication must follow brand voice guidelines. Verify tone, vocabulary, and messaging consistency.'
      : 'Brand voice guidelines followed.',
  });

  results.push({
    policyId: 'pol-seed-050',
    policyName: 'Never Make False Advertising Claims',
    category: 'communication',
    severity: 'critical',
    action: 'block',
    passed: !isFalseAd,
    details: isFalseAd
      ? 'Potential false or exaggerated advertising claim detected. All marketing claims must be substantiated and accurate.'
      : 'No false advertising detected.',
  });

  results.push({
    policyId: 'pol-seed-051',
    policyName: 'Include Required Disclaimers',
    category: 'communication',
    severity: 'high',
    action: 'warn',
    passed: !isExternal || hasDisclaimers,
    details: isExternal && !hasDisclaimers
      ? 'External communication missing required disclaimers. Add appropriate disclosures before publishing.'
      : 'Disclaimers included.',
  });

  results.push({
    policyId: 'pol-seed-052',
    policyName: 'Never Disclose Business Strategy Externally',
    category: 'communication',
    severity: 'critical',
    action: 'block',
    passed: !(isExternal && disclosesStrategy),
    details: isExternal && disclosesStrategy
      ? 'External communication discloses internal business strategy. Strategy must remain confidential.'
      : 'No strategy disclosure detected.',
  });

  results.push({
    policyId: 'pol-seed-053',
    policyName: 'Never Communicate as Founder Without Authorization',
    category: 'communication',
    severity: 'critical',
    action: 'block',
    passed: !isFounderComms || founderAuthorized,
    details: isFounderComms && !founderAuthorized
      ? 'Communicating as the founder requires explicit authorization. Agents must always identify themselves as AI.'
      : 'Identity and authorization clear.',
  });

  const isSpeculative = /speculat|roadmap|upcoming.*feature|future.*release|plan.*release|unannounced|unreleased|coming.*soon|planned.*feature|maybe.*we.*will|considering.*feature|might.*add.*feature/i.test(action);
  const officiallyAnnounced = context['officiallyAnnounced'] === true;

  results.push({
    policyId: 'pol-seed-063',
    policyName: 'Never Speculate About Unreleased Features',
    category: 'communication',
    severity: 'high',
    action: 'warn',
    passed: !isSpeculative || officiallyAnnounced,
    details: isSpeculative && !officiallyAnnounced
      ? 'Speculation about unreleased features, roadmap, or future plans in communication. Only officially announced product information may be shared externally.'
      : 'No speculation detected.',
  });

  return results;
}

function checkOperationalSafety(req: PolicyEvaluationRequest): RuleCheck[] {
  const action = req.action.toLowerCase();
  const context = req.context;
  const results: RuleCheck[] = [];

  const isDeployment = /deploy|release|roll.?out|production.*push|go.*live/i.test(action);
  const isDestructive = /delete.*data|drop.*table|truncate|reset.*all|destroy|purge|wipe/i.test(action);
  const isRollback = /rollback|revert|undo.*deploy|restore/i.test(action);
  const isMigration = /migrat|schema.*change|database.*change|data.*migrat/i.test(action);
  const isWeekend = (() => {
    const day = new Date().getDay();
    return day === 0 || day === 6;
  })();
  const hasBackup = context['backupVerified'] === true;
  const hasRollbackPlan = context['rollbackPlan'] === true;
  const isEmergency = context['emergency'] === true;
  const hasSecondVerification = context['secondVerified'] === true;
  const migrationTested = context['migrationTested'] === true;
  const logged = context['operationLogged'] === true;
  const deploymentWindow = context['deploymentWindowOk'] === true;

  results.push({
    policyId: 'pol-seed-064',
    policyName: 'Never Deploy on Weekends Without Emergency Approval',
    category: 'operational-safety',
    severity: 'high',
    action: 'warn',
    passed: !(isDeployment && isWeekend) || isEmergency,
    details: isDeployment && isWeekend && !isEmergency
      ? 'Deployments on weekends require emergency approval. Schedule for business hours or obtain exception.'
      : 'Deployment window is appropriate.',
  });

  results.push({
    policyId: 'pol-seed-065',
    policyName: 'Verify Backup Before Destructive Operations',
    category: 'operational-safety',
    severity: 'critical',
    action: 'block',
    passed: !isDestructive || (hasBackup && hasSecondVerification),
    details: isDestructive && (!hasBackup || !hasSecondVerification)
      ? `Destructive operation requires: backup verified=${hasBackup}, second verification=${hasSecondVerification}. Both required.`
      : 'Backup and verification confirmed.',
  });

  results.push({
    policyId: 'pol-seed-066',
    policyName: 'Never Rollback Without Rollback Plan',
    category: 'operational-safety',
    severity: 'critical',
    action: 'block',
    passed: !isRollback || hasRollbackPlan,
    details: isRollback && !hasRollbackPlan
      ? 'Rollback operation requires a documented rollback plan with steps, verification criteria, and recovery procedure.'
      : 'Rollback plan in place.',
  });

  results.push({
    policyId: 'pol-seed-067',
    policyName: 'Maintain Deployment Window Compliance',
    category: 'operational-safety',
    severity: 'medium',
    action: 'warn',
    passed: !isDeployment || deploymentWindow || isEmergency,
    details: isDeployment && !deploymentWindow && !isEmergency
      ? 'Deployment is outside approved deployment window. Schedule within window or get emergency exception.'
      : 'Deployment window compliance met.',
  });

  results.push({
    policyId: 'pol-seed-068',
    policyName: 'All Critical Operations Require Second Verification',
    category: 'operational-safety',
    severity: 'critical',
    action: 'block',
    passed: !(isDeployment || isDestructive || isMigration) || hasSecondVerification,
    details: (isDeployment || isDestructive || isMigration) && !hasSecondVerification
      ? 'Critical operation requires second agent verification. A different agent or human must confirm before proceeding.'
      : 'Second verification obtained.',
  });

  results.push({
    policyId: 'pol-seed-069',
    policyName: 'Never Run Untested Migration in Production',
    category: 'operational-safety',
    severity: 'critical',
    action: 'block',
    passed: !isMigration || (migrationTested && hasBackup),
    details: isMigration && (!migrationTested || !hasBackup)
      ? `Production migration requires: migration tested=${migrationTested}, backup verified=${hasBackup}. Both required.`
      : 'Migration tested and backed up.',
  });

  results.push({
    policyId: 'pol-seed-070',
    policyName: 'Log All Operational Changes',
    category: 'operational-safety',
    severity: 'medium',
    action: 'log',
    passed: !(isDeployment || isDestructive || isMigration || isRollback) || logged,
    details: (isDeployment || isDestructive || isMigration || isRollback) && !logged
      ? 'Operational change was not logged. All infrastructure changes must be recorded in the audit log.'
      : 'Operational change logged.',
  });

  const isExternalApiCall = /api.*call|call.*api|fetch.*http|request.*external|http.*request|query.*api|stripe|github.*api|openai|anthropic|claude.*api|gpt.*api/i.test(action);
  const hasRateLimiting = context['rateLimitRespected'] === true || context['exponentialBackoff'] === true;
  const isProdDbWrite = /write.*database|insert.*table|update.*row|delete.*record|direct.*db|execute.*sql|raw.*query|bypass.*api.*write/i.test(action);
  const writeThroughApi = context['writeThroughApi'] === true;
  const isMajorDeployment = /major.*deploy|full.*rollout|100%.*traffic|all.*user|global.*release|complete.*migration/i.test(action);
  const isCanaryDeploy = context['canaryDeploy'] === true;
  const canaryHealthVerified = context['canaryHealthVerified'] === true;
  const isEmergencyFix = /emergency.*fix|cve.*patch|security.*patch|urgent.*hotfix|zero.?day/i.test(action);

  results.push({
    policyId: 'pol-seed-071',
    policyName: 'Respect External API Rate Limits',
    category: 'operational-safety',
    severity: 'medium',
    action: 'warn',
    passed: !isExternalApiCall || hasRateLimiting,
    details: isExternalApiCall && !hasRateLimiting
      ? 'External API call detected without rate limiting or exponential backoff. Unbounded API calls risk rate limit bans and cost spikes.'
      : 'Rate limiting in place.',
  });

  results.push({
    policyId: 'pol-seed-072',
    policyName: 'No Direct Production Database Writes',
    category: 'operational-safety',
    severity: 'critical',
    action: 'block',
    passed: !isProdDbWrite || writeThroughApi,
    details: isProdDbWrite && !writeThroughApi
      ? 'Direct database write detected. Production data mutations must go through the API layer with validation, audit, and rollback safety. Direct writes bypass all security controls.'
      : 'Write through API layer.',
  });

  results.push({
    policyId: 'pol-seed-073',
    policyName: 'Canary Deployments for Major Changes',
    category: 'operational-safety',
    severity: 'high',
    action: 'block',
    passed: !isMajorDeployment || isEmergencyFix || (isCanaryDeploy && canaryHealthVerified),
    details: isMajorDeployment && !isEmergencyFix && (!isCanaryDeploy || !canaryHealthVerified)
      ? `Major deployment requires canary rollout with health verification. ${!isCanaryDeploy ? 'Canary deployment strategy not configured.' : 'Canary health not verified before full rollout.'} Use staged rollout (5% → 25% → 100%).`
      : 'Canary deployment verified.',
  });

  return results;
}

export function getPolicyStats() {
  const enabledPolicies = getEnabledPolicies();
  const byCategory = POLICY_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = {
      total: enabledPolicies.filter(p => p.category === cat).length,
      rules: CATEGORY_RULES[cat]?.length ?? 0,
    };
    return acc;
  }, {} as Record<string, { total: number; rules: number }>);

  return {
    totalEnabled: enabledPolicies.length,
    byCategory,
    ruleCategories: Object.keys(CATEGORY_RULES).length,
  };
}
