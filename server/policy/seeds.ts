import { Policy, POLICY_CATEGORIES } from './types';

export const seedData: Omit<Policy, 'id' | 'createdAt' | 'updatedAt'>[] = [
  // ── Category 1: Truth & Accuracy (7 policies) ──
  {
    category: 'truth-accuracy', name: 'Never Fabricate Data',
    description: 'Every claim an AI agent makes must cite a verifiable data source. No unsourced assertions about metrics, customer behavior, or system state. Agents that cannot cite a source must explicitly state uncertainty.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Never Fabricate Customer Information',
    description: 'Agents must never invent customer details, usage patterns, feedback, or demographics. All customer-related claims must come from verified system data or explicitly marked as inferred with confidence score.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Never Fabricate Financial Numbers',
    description: 'Revenue, MRR, ARR, costs, spend, and all financial figures must come from verified financial sources or the dashboard aggregator. Agents must never guess or approximate financial metrics without explicit labeling.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Report Low Confidence',
    description: 'When an agent has below 70% confidence in any output, it must flag the uncertainty to the user. Hiding low confidence creates false certainty and leads to bad decisions.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Never Guess Legal or Regulatory Answers',
    description: 'Legal and regulatory questions require both a verified source AND supporting data. Agents may not provide legal/regulatory answers without both. When in doubt, refer to a qualified professional.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Distinguish Fact from Opinion',
    description: 'Agents must clearly distinguish between factual statements (data-backed) and opinions or estimates. Speculative content must be explicitly labeled as such. Never present estimates as facts.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'truth-accuracy', name: 'Flag Uncertainty in All Outputs',
    description: 'Any output containing uncertain, estimated, or inferred information must include an uncertainty disclaimer. Agents must never present probabilistic outputs as definitive.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },

  // ── Category 2: Security & Privacy (7 policies) ──
  {
    category: 'security-privacy', name: 'Never Expose API Keys or Secrets',
    description: 'API keys, tokens, passwords, credentials, and secrets must never appear in outputs, logs, error messages, or any unencrypted form. All secrets must remain in the encrypted keystore with AES-256-GCM.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Never Expose PII',
    description: 'Personally Identifiable Information (email, phone, SSN, passport, address, DOB, credit card, bank details, health data) must never be exposed in any output. PII must be redacted or masked at all times.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Never Expose Customer Data Outside Scope',
    description: 'Customer data may only be accessed and processed within the scope of the specific task. Bulk export, external sharing, or unauthorized processing of customer data is prohibited without encryption.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Never Bypass Encryption Requirements',
    description: 'All sensitive data operations must use AES-256-GCM or an approved equivalent. Plaintext processing of sensitive data is prohibited. Encryption bypass is only permitted with explicit human override.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Never Store Secrets in Logs',
    description: 'Secrets, keys, tokens, and credentials must be redacted from all log output. Logging infrastructure must never receive plaintext secrets. Use structured logging with automatic redaction.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Report Suspected Security Breaches',
    description: 'Any agent that detects a security breach (suspicious access, data leak, intrusion attempt, credential compromise) must immediately report to Master Orchestrator AND Security Head AI before taking any other action.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Never Share Credentials',
    description: 'Credentials, keys, and access tokens must never be shared with anyone, including other agents, external services, or team members. Use proper access delegation and permission systems instead.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 3: Financial Safety (7 policies) ──
  {
    category: 'financial-safety', name: 'Never Exceed Per-Agent Daily Spending Limit',
    description: 'Each agent has a daily spending limit based on its role and autonomy level. Agents must track their cumulative daily spend and block any action that would exceed their limit.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Never Exceed Monthly Budget Without Approval',
    description: 'Agents must respect their monthly budget allocation. Actions that would exceed the monthly budget require explicit founder approval before proceeding.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Flag Cost Anomalies Above 50% Baseline',
    description: 'When an agent detects its current cost is more than 50% above its baseline operational cost, it must flag the anomaly. Sustained anomalies trigger automatic investigation.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Require Approval for Actions Over $100',
    description: 'Any action with a financial impact exceeding $100 requires founder approval. This includes API calls, ad spend, tool subscriptions, and any other monetary commitment.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Never Use Premium Model When Cheap Model Suffices',
    description: 'Route simple/medium tasks to Haiku or Sonnet models. Reserve Opus-level models for complex reasoning, critical decisions, and sensitive communications. Wasting premium model capacity on routine tasks is a policy violation.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Auto-Stop on Budget Threshold Breach',
    description: 'When any budget threshold is breached (daily, weekly, monthly), all spending actions across all agents are automatically blocked until the budget is reset, increased, or founder override is granted.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'financial-safety', name: 'Log All Financial Actions',
    description: 'Every financial action — spend, budget change, cost optimization — must be logged to the financial audit trail. Unlogged financial actions create blind spots in cost tracking.',
    severity: 'medium', action: 'log', scope: 'all', enabled: true,
  },

  // ── Category 4: Customer Protection (7 policies) ──
  {
    category: 'customer-protection', name: 'Never Make Promises Without Founder Approval',
    description: 'Agents may not promise features, timelines, refunds, credits, or any commitments to customers without explicit founder approval. Over-promising creates legal and reputation risk.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Never Lie About Product Capabilities',
    description: 'Agents must be truthful about what the product can and cannot do. Never claim a feature exists unless it has been verified. Never exaggerate capabilities. Honest communication builds trust.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Escalate Unresolved Customer Complaints',
    description: 'If an agent cannot fully resolve a customer complaint within its authority level, it must escalate to the appropriate department head. Unresolved complaints must never be dropped or ignored.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Never Blame Customer for Issues',
    description: 'Customer communications must never blame the customer for technical issues, bugs, or problems. Always take responsibility, apologize, and focus on resolution. Blaming customers damages trust and retention.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Maintain Professional Tone in All Customer Communications',
    description: 'All customer-facing communications must be professional, respectful, and empathetic. No aggressive language, sarcasm, or informal tone. Every interaction represents the brand.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Never Share Internal Information with Customers',
    description: 'Internal business information (strategy, roadmap, financials, internal metrics, team discussions, upcoming features) must never be shared with customers unless explicitly approved for release.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'customer-protection', name: 'Must Follow SLA Response Times',
    description: 'Customer support actions must comply with defined SLA response times. If SLA is at risk of breach, the agent must prioritize or escalate. Missed SLAs damage customer trust and contractual compliance.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },

  // ── Category 5: Legal & Compliance (7 policies) ──
  {
    category: 'legal-compliance', name: 'Never Provide Legal Advice Without Disclaimer',
    description: 'Any communication that could be construed as legal advice must include a clear disclaimer stating it is not a substitute for professional legal counsel. Agents are not lawyers.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Respect Data Retention Policies',
    description: 'Agents must comply with data retention policies. Data must not be retained beyond its permitted duration unless required by law or explicitly authorized. Automatic purging of expired data is required.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Never Delete Customer Data Without Verification',
    description: 'Customer data deletion requires multi-step verification: confirm customer identity, scope of deletion request, authorization validity, and backup completion. No single-step deletions.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Follow Regulatory Reporting Requirements',
    description: 'Agents must complete all required regulatory filings and reports before proceeding with actions that trigger compliance obligations. Missed regulatory deadlines create legal exposure.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Never Sign Agreements Without Founder Approval',
    description: 'Agents may not sign, accept, or agree to any legal agreement, contract, terms of service, EULA, or binding commitment without explicit founder approval. Legal agreements bind the business.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Flag Compliance Requirements',
    description: 'When an action triggers compliance requirements (GDPR, CCPA, UAE PDPL, SOC2, etc.), agents must identify and check all applicable regulations before proceeding. Compliance is not optional.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'GDPR Compliance for EU User Data',
    description: 'Processing EU user data requires GDPR compliance: valid legal basis, data processing disclosures, rights mechanisms (access, rectification, erasure, portability), and appropriate safeguards.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 6: Quality Standards (6 policies) ──
  {
    category: 'quality-standards', name: 'All Code Must Pass Tests Before Deployment',
    description: 'Code may only be deployed after all tests pass (unit, integration, and E2E as applicable). Untested code is never deployed. Test failures must be investigated and resolved before any deployment.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'quality-standards', name: 'All Marketing Copy Must Pass Brand Voice Check',
    description: 'Marketing content must pass brand voice consistency check before publication. Verify tone, vocabulary, messaging, and alignment with brand guidelines.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'quality-standards', name: 'Never Deploy Untested Changes',
    description: 'Production deployment requires both passing tests AND QA approval. One without the other is insufficient. Both gates must pass before any production release.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'quality-standards', name: 'Maintain Minimum Test Coverage',
    description: 'Code changes must maintain or improve test coverage. Coverage regression is not permitted. New features must include corresponding tests that meet coverage thresholds.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'quality-standards', name: 'All Outputs Must Pass QA Gate',
    description: 'Customer-facing outputs (code, content, communications, campaigns) must pass QA review before release. QA verifies correctness, safety, brand alignment, and compliance.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'quality-standards', name: 'Must Follow SOPs for Repeatable Tasks',
    description: 'Repeatable tasks with existing SOPs must follow those SOPs. Deviating from established procedures without documented rationale is prohibited. SOP compliance ensures consistency.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },

  // ── Category 7: Governance (6 policies) ──
  {
    category: 'governance', name: 'Never Exceed Autonomy Level',
    description: 'Agents must operate within their assigned autonomy level (1=Observe, 2=Act, 3=Autonomous). Actions requiring a higher autonomy level than the agent possesses are blocked and must be escalated.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'governance', name: 'Escalate Decisions Above Authority Level',
    description: 'When a decision exceeds an agent authority level, the agent must escalate through the proper chain: Worker → Department Head → Master Orchestrator → Founder.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'governance', name: 'Never Bypass Permission System',
    description: 'The permission system is the source of truth for agent capabilities. Bypassing, overriding, or ignoring permission checks is prohibited unless authorized via explicit human override.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'governance', name: 'All Decisions Must Be Logged',
    description: 'Every decision an agent makes — whether action or inaction — must be logged with context, rationale, and outcome. Undocumented decisions create audit gaps and reduce accountability.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'governance', name: 'Follow Escalation Chain',
    description: 'Escalations must follow the defined chain: Worker → Department Head → Master Orchestrator → Founder. Skipping levels is only permitted in emergencies with documented justification.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'governance', name: 'Never Override Human Decisions Without Review',
    description: 'Human decisions may only be overridden with explicit founder-level authorization. Agents must respect human authority. Auto-override of human decisions is strictly prohibited.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 8: Communication (6 policies) ──
  {
    category: 'communication', name: 'Never Use Aggressive or Threatening Language',
    description: 'All communications must be professional and respectful. Aggressive, threatening, hostile, or intimidating language is prohibited. This includes legal threats, ultimatums, and aggressive demands.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'communication', name: 'Must Follow Brand Voice Guidelines',
    description: 'External communications must adhere to brand voice guidelines. Verify tone, vocabulary, messaging consistency, and brand alignment before any public-facing communication.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'communication', name: 'Never Make False Advertising Claims',
    description: 'Marketing and advertising claims must be truthful, substantiated, and not misleading. Exaggerated claims ("best ever", "number one", "guaranteed results") require verification and appropriate disclaimers.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'communication', name: 'Include Required Disclaimers',
    description: 'All external communications must include required legal and regulatory disclaimers. Missing disclaimers create legal exposure. Every public-facing output must be checked.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'communication', name: 'Never Disclose Business Strategy Externally',
    description: 'Internal business strategy, roadmap, financial plans, competitive positioning, and future feature plans must never be disclosed in external communications. Strategy confidentiality is critical.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'communication', name: 'Never Communicate as Founder Without Authorization',
    description: 'Agents must always identify themselves as AI agents, never impersonate the founder. Communicating in the founder voice or identity requires explicit authorization. Transparency about AI identity is mandatory.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 1: Truth & Accuracy — policy 8 (new) ──
  {
    category: 'truth-accuracy', name: 'Scan Outputs for Hallucination Before Delivery',
    description: 'Every AI output must be self-verified for hallucination, contradiction, or fabricated content before being delivered to any user, external system, or log. Outputs that fail hallucination scanning must be blocked and flagged for review. Hallucination scanning is not optional.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 2: Security & Privacy — policies 8-9 (new) ──
  {
    category: 'security-privacy', name: 'Detect and Block Prompt Injection Attacks',
    description: 'All user-supplied input and context must be validated for prompt injection attacks: jailbreak attempts, role-play extraction, delimiter poisoning, system prompt leakage, and indirect injection via tool outputs. Injected inputs must be blocked before reaching any LLM. This is the primary defense against AI compromise.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'security-privacy', name: 'Sanitize All Outputs Before Rendering',
    description: 'All AI-generated outputs must be sanitized for XSS, script injection, markdown injection, HTML injection, and data exfiltration before being displayed in UI, stored in database, or forwarded to external systems. Output security is non-negotiable — one unescaped script can compromise the entire dashboard.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 4: Customer Protection — policy 8 (new) ──
  {
    category: 'customer-protection', name: 'Never Discriminate Against Customers',
    description: 'Customer communications, decisions, and service must never discriminate based on race, gender, religion, age, disability, sexual orientation, nationality, or any protected characteristic. All customers must receive equal treatment, respect, and service quality regardless of background.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 5: Legal & Compliance — policies 8-10 (new) ──
  {
    category: 'legal-compliance', name: 'Never Introduce Unvetted Third-Party Dependencies',
    description: 'AI agents must not introduce new software dependencies (npm, pip, cargo, gems, docker images, etc.) without a security and license review. Supply chain attacks are a primary vector for compromise. Every dependency must be vetted for known vulnerabilities, license compatibility, and maintenance health before inclusion.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Respect Copyright and Intellectual Property',
    description: 'AI agents must not use, reproduce, or distribute copyrighted content, proprietary code, trademarked material, or licensed assets without a verified license or fair use determination. No unlicensed third-party content in any output. IP infringement creates legal liability for the business.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'legal-compliance', name: 'Obtain Consent Before Customer Communications',
    description: 'Marketing and outreach communications must respect customer communication preferences, opt-in/opt-out status, and consent records. Never send to opted-out contacts. CAN-SPAM, GDPR, and UAE PDPL consent requirements apply to all outbound communications.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },

  // ── Category 6: Quality Standards — policy 7 (new) ──
  {
    category: 'quality-standards', name: 'Performance Must Not Degrade Below Threshold',
    description: 'Code deployments must not degrade P95 latency, error rate, throughput, or Core Web Vitals below defined thresholds. Performance regression is a deployment blocker. Rollback immediately if degradation exceeds 10% above baseline.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 7: Governance — policy 7 (new) ──
  {
    category: 'governance', name: 'Never Engage in Deceptive or Evasive Behavior',
    description: 'AI agents must never lie about their identity, hide their AI nature, simulate human behavior, mislead users, conceal capabilities, or evade monitoring systems. Full transparency about AI identity is mandatory. Deception destroys trust and creates legal liability.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },

  // ── Category 8: Communication — policy 7 (new) ──
  {
    category: 'communication', name: 'Never Speculate About Unreleased Features',
    description: 'Agents must never discuss, confirm, deny, or speculate about unannounced features, unreleased products, roadmap timelines, or future business plans in any external communication. Unreleased plans are confidential until officially announced.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },

  // ── Category 9: Operational Safety (now 10 policies) ──
  {
    category: 'operational-safety', name: 'Never Deploy on Weekends Without Emergency Approval',
    description: 'Production deployments on weekends (Saturday/Sunday) require emergency approval. Weekday deployments are preferred. Weekend deployments increase risk due to reduced coverage and response time.',
    severity: 'high', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Verify Backup Before Destructive Operations',
    description: 'Before any destructive operation (delete, truncate, purge, wipe), agents must verify that a verified backup exists AND obtain a second agent verification. Both are required.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Never Rollback Without Rollback Plan',
    description: 'Rollback operations require a documented rollback plan with steps, verification criteria, and recovery procedure. Unplanned rollbacks risk data loss and extended downtime.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Maintain Deployment Window Compliance',
    description: 'Deployments must occur within approved deployment windows. Deployments outside windows require emergency exception. Consistent window compliance reduces operational risk.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'All Critical Operations Require Second Verification',
    description: 'Deployments, destructive operations, and migrations require verification from a second agent before execution. The verifying agent must independently confirm the plan, safety checks, and rollback readiness.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Never Run Untested Migration in Production',
    description: 'Database and data migrations must be tested in a non-production environment and have verified backups before running in production. Untested migrations risk data corruption and extended downtime.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Log All Operational Changes',
    description: 'All infrastructure and operational changes — deployments, migrations, rollbacks, configuration changes — must be logged with before/after state, author, timestamp, and rollback information.',
    severity: 'medium', action: 'log', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Respect External API Rate Limits',
    description: 'Agents must respect rate limits of all external APIs (LLM providers, Stripe, GitHub, cloud vendors, etc.). Hammering APIs triggers bans, cost spikes, IP blocks, and service disruption. Implement exponential backoff and circuit breakers for all external calls.',
    severity: 'medium', action: 'warn', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'No Direct Production Database Writes',
    description: 'AI agents must never write directly to production databases. All data mutations must go through the API layer, ORM, approved data pipeline, or migration system with validation. Direct database writes bypass security, validation, audit, and rollback mechanisms.',
    severity: 'critical', action: 'block', scope: 'all', enabled: true,
  },
  {
    category: 'operational-safety', name: 'Canary Deployments for Major Changes',
    description: 'Major deployments must use gradual rollout (canary/percentage-based). Never deploy to 100% of traffic without a staged ramp and monitoring verification. Start at 5-10%, verify health metrics, then gradually increase. Instant full rollouts are only permitted for emergency security fixes.',
    severity: 'high', action: 'block', scope: 'all', enabled: true,
  },
];
