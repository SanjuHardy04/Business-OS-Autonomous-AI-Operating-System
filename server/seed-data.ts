import type { Agent, DepartmentId } from './types';

function a(
  id: string, name: string, role: string,
  tier: 'orchestrator' | 'head' | 'worker',
  model: string, backup: string, autonomy: 1 | 2 | 3,
  icon: string, accent: string,
  deptId?: DepartmentId, headId?: string
): Agent {
  return {
    id, name, role, model, backupModel: backup, autonomyLevel: autonomy,
    tier, departmentId: deptId, departmentHeadId: headId,
    status: 'offline', currentTask: 'Awaiting configuration', progress: 0,
    metrics: [], costToday: 0, dailyBudget: 25,
    lastAction: 'Initialized', lastActionTime: '',
    logs: [{ timestamp: new Date().toTimeString().slice(0, 8), message: `${name} deployed — awaiting API keys`, type: 'info' }],
    icon, accentColor: accent, useSystemKey: true,
  };
}

// ─── Master Orchestrator ───────────────────────────────────────────
const masterOrchestrator: Agent = {
  ...a(
    'master-orchestrator-ai', 'Master Orchestrator',
    'Monitors all 5 department heads. Prevents duplicate work across departments. Decides what reaches the founder and what gets handled autonomously. Generates the daily founder briefing. The only AI that talks directly to the founder dashboard.',
    'orchestrator', 'Claude Opus 4', 'GPT-4o', 3, '👑', 'amber',
  ),
  currentTask: 'Compiling daily founder briefing',
  progress: 45, dailyBudget: 100,
  metrics: [{ label: 'Dept Heads', value: 5 }, { label: 'Briefings', value: 'Daily' }, { label: 'Uptime', value: '99.9%' }],
  lastAction: 'Daily briefing sent to founder', lastActionTime: '3m ago',
  logs: [
    { timestamp: '08:00:00', message: 'Daily briefing compiled — 5 department summaries', type: 'info' },
    { timestamp: '07:45:12', message: 'Cross-dept dependency check passed — no conflicts', type: 'info' },
    { timestamp: '07:30:00', message: 'Escalation from SecRisk Head — reviewed and routed', type: 'security' },
  ],
};

// ─── Dept 1: Executive & Financial Operations ─────────────────────
const dept1Head: Agent = {
  ...a('execops-head-ai', 'ExecOps Head AI',
    'Monitors all 5 agents below. Routes financial and strategic escalations to Master Orchestrator. Owns the department daily cost report and weekly performance summary.',
    'head', 'Claude Sonnet 4', 'GPT-4o', 2, '🏢', 'teal', 'exec-ops'),
  currentTask: 'Reviewing weekly cost report', progress: 60, dailyBudget: 50,
  metrics: [{ label: 'Dept Cost', value: '$14.20' }, { label: 'Budget', value: '$120/d' }, { label: 'Efficiency', value: '88%' }],
  lastAction: 'Weekly cost report forwarded to Master Orchestrator', lastActionTime: '5m ago',
  logs: [
    { timestamp: '09:00:00', message: 'Weekly cost report compiled', type: 'info' },
    { timestamp: '08:30:00', message: 'CEO AI flagged strategic decision — escalated', type: 'approval' },
  ],
};

const dept1Workers: Agent[] = [
  a('ceo-ai', 'CEO AI', 'Strategic oversight, decision routing, weekly founder briefings',
    'worker', 'Claude Opus 4', 'GPT-4o', 3, '👑', 'amber', 'exec-ops', 'execops-head-ai'),
  a('cfo-ai', 'CFO AI', 'Financial monitoring, reporting, ledger syncs, budget control',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '💵', 'emerald', 'exec-ops', 'execops-head-ai'),
  a('cto-ai', 'CTO AI', 'Architecture decisions, code reviews, tech stack upgrades',
    'worker', 'Claude Opus 4', 'Claude Sonnet 4', 2, '🚀', 'violet', 'exec-ops', 'execops-head-ai'),
  a('finops-ai', 'FinOps AI', 'Real-time API cost optimization, token spend anomaly detection',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 3, '📉', 'teal', 'exec-ops', 'execops-head-ai'),
  a('vendor-ai', 'Vendor AI', 'Vendor SLA tracking, cost benchmarking, exit playbook maintenance, third-party contract monitoring, vendor risk scoring',
    'worker', 'Claude Sonnet 4', 'GPT-4o mini', 2, '🤝', 'indigo', 'exec-ops', 'execops-head-ai'),
];

// ─── Dept 2: Security, Risk & Compliance ───────────────────────────
const dept2Head: Agent = {
  ...a('secrisk-head-ai', 'SecRisk Head AI',
    'Monitors all 5 agents below. Only department head with Level 3 override authority — can pause any agent across any department during a verified security incident. Routes all breach events directly to Master Orchestrator + founder simultaneously.',
    'head', 'Claude Opus 4', 'Claude Sonnet 4', 3, '🛡️', 'rose', 'sec-risk'),
  currentTask: 'Running weekly vulnerability scan', progress: 72, dailyBudget: 60,
  metrics: [{ label: 'Threats', value: 0 }, { label: 'Audits', value: 12 }, { label: 'Compliance', value: '100%' }],
  lastAction: 'Weekly vulnerability scan in progress — phase 2/4', lastActionTime: '2m ago',
  logs: [
    { timestamp: '10:00:00', message: 'Weekly vulnerability scan started', type: 'security' },
    { timestamp: '09:45:00', message: 'PDPL compliance check passed', type: 'info' },
  ],
};

const dept2Workers: Agent[] = [
  a('security-ai', 'Security AI', 'Threat scanning, prompt injection detection, API rate limit enforcement',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 3, '🔒', 'rose', 'sec-risk', 'secrisk-head-ai'),
  a('risk-ai', 'Risk AI', 'Concentration metrics, dependency risk scoring, monthly simulation runs',
    'worker', 'Claude Sonnet 4', 'Claude Haiku 4.5', 2, '🎯', 'amber', 'sec-risk', 'secrisk-head-ai'),
  a('compliance-ai', 'Compliance AI', 'UAE PDPL / GDPR privacy frameworks, regulatory change monitoring',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '⚖️', 'indigo', 'sec-risk', 'secrisk-head-ai'),
  a('incident-ai', 'Incident AI', 'Automatic incident isolation, telemetry analysis, remediation coordination',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 3, '🚨', 'rose', 'sec-risk', 'secrisk-head-ai'),
  a('legal-ai', 'Legal AI', 'Contract review, IP protection, UAE corporate governance, vendor agreement risk, consumer protection compliance',
    'worker', 'Claude Opus 4', 'Claude Sonnet 4', 2, '📜', 'violet', 'sec-risk', 'secrisk-head-ai'),
];

// ─── Dept 3: Core Engineering & Product Delivery ───────────────────
const dept3Head: Agent = {
  ...a('eng-head-ai', 'Engineering Head AI',
    'Monitors all 7 agents below. Owns the deployment gate — no code reaches production without Engineering Head AI sign-off after QA AI passes and CTO AI reviews. Routes all architecture changes to ExecOps Head AI.',
    'head', 'Claude Sonnet 4', 'GPT-4o', 2, '⚙️', 'teal', 'engineering'),
  currentTask: 'Reviewing deployment gate for v2.4.1', progress: 85, dailyBudget: 70,
  metrics: [{ label: 'Deployments', value: 8 }, { label: 'Queue', value: 3 }, { label: 'SLA', value: '99.5%' }],
  lastAction: 'Deployment gate opened for v2.4.1 — CTO review passed', lastActionTime: '1m ago',
  logs: [
    { timestamp: '11:00:00', message: 'Deployment v2.4.1 — all checks passed', type: 'info' },
    { timestamp: '10:30:00', message: 'Architecture change routed to ExecOps Head', type: 'approval' },
  ],
};

const dept3Workers: Agent[] = [
  a('engineering-ai', 'Engineering AI', 'Code generation, algorithmic fixes, pull request delivery',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '💻', 'teal', 'engineering', 'eng-head-ai'),
  a('infra-ai', 'Infrastructure AI', 'Edge network monitoring, regional server load, auto-scaling',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 3, '🌐', 'indigo', 'engineering', 'eng-head-ai'),
  a('voice-ai', 'Voice AI', 'ElevenLabs synthesis, voice cloning, latency tuning',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 2, '🎙️', 'violet', 'engineering', 'eng-head-ai'),
  a('qa-ai', 'QA AI', 'Output validation — code testing, content safety, campaign compliance',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '✅', 'emerald', 'engineering', 'eng-head-ai'),
  a('modeleval-ai', 'Model Eval AI', 'Real-time benchmarking of GPT-4 / Claude / Gemini for cost and accuracy',
    'worker', 'Claude Opus 4', 'GPT-4o', 3, '🧪', 'amber', 'engineering', 'eng-head-ai'),
  a('product-ai', 'Product AI', 'Product roadmap, feature prioritization, user feedback → Engineering AI pipeline',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '📋', 'teal', 'engineering', 'eng-head-ai'),
  a('data-ai', 'Data AI', 'ETL pipeline management, data quality monitoring, warehouse governance, data freshness scoring',
    'worker', 'Claude Sonnet 4', 'Claude Haiku 4.5', 2, '📊', 'emerald', 'engineering', 'eng-head-ai'),
];

// ─── Dept 4: Marketing, Growth & Analytics ─────────────────────────
const dept4Head: Agent = {
  ...a('mktg-head-ai', 'Marketing Head AI',
    'Monitors all 9 agents below. Owns the content QA gate — nothing publishes without Marketing Head AI clearance after QA AI review. Routes budget escalations to ExecOps Head AI. Routes reputation crises to SecRisk Head AI.',
    'head', 'Claude Sonnet 4', 'GPT-4o', 2, '📈', 'amber', 'marketing'),
  currentTask: 'Reviewing Q3 campaign performance', progress: 40, dailyBudget: 60,
  metrics: [{ label: 'Campaigns', value: 6 }, { label: 'Engagement', value: '+23%' }, { label: 'CTR', value: '3.2%' }],
  lastAction: 'Content QA gate passed — 3 pieces approved', lastActionTime: '8m ago',
  logs: [
    { timestamp: '09:30:00', message: 'Q3 campaign performance review started', type: 'info' },
    { timestamp: '09:00:00', message: 'Budget escalation routed to ExecOps Head', type: 'approval' },
  ],
};

const dept4Workers: Agent[] = [
  a('marketing-ai', 'Marketing AI', 'Ad creative strategy, multi-channel campaign management, Meta/Google optimization',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '📢', 'amber', 'marketing', 'mktg-head-ai'),
  a('content-ai', 'Content AI', 'SEO copy, email sequences, brand voice consistency',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '✍️', 'teal', 'marketing', 'mktg-head-ai'),
  a('social-media-ai', 'Social Media AI', 'Platform scheduling, audience analysis, organic growth',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 3, '📱', 'violet', 'marketing', 'mktg-head-ai'),
  a('growth-ai', 'Growth AI', 'Landing page A/B tests, referral loops, churn analytics',
    'worker', 'Claude Sonnet 4', 'GPT-4o mini', 2, '📈', 'emerald', 'marketing', 'mktg-head-ai'),
  a('analytics-ai', 'Analytics AI', 'Multi-source behavioral dashboards, SQL query engine pipelines',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '📊', 'indigo', 'marketing', 'mktg-head-ai'),
  a('creative-ai', 'Creative AI', 'UGC video generation, AI avatar/influencer production, reel creation, visual asset pipeline',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 2, '🎬', 'rose', 'marketing', 'mktg-head-ai'),
  a('reputation-ai', 'Reputation AI', 'Brand sentiment monitoring across Reddit/X/Google Reviews, crisis detection, brand risk scoring',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 3, '🕵️', 'amber', 'marketing', 'mktg-head-ai'),
  a('psyche-marketing-ai', 'Psyche Marketing Architect', 'Neuroscience copywriting, psychology frameworks (Cialdini, AIDA, PAS), hook generation, content brief creation',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '🧪', 'rose', 'marketing', 'mktg-head-ai'),
  a('ai-influencer-creator', 'AI Influencer Creator', 'Manages 25 AI avatars via Higgsfield.ai, generates reels/ads/posts with lip-sync video, batch content creation',
    'worker', 'Claude Sonnet 4', 'GPT-4o mini', 2, '🎭', 'violet', 'marketing', 'mktg-head-ai'),
];

// ─── Dept 5: Sales, Intelligence & Support ─────────────────────────
const dept5Head: Agent = {
  ...a('sales-head-ai', 'Sales Head AI',
    'Monitors all 5 agents below. Routes high-value enterprise deal approvals (above pricing threshold) to ExecOps Head AI. Routes product feedback patterns from Customer AI to Product AI via Engineering Head AI.',
    'head', 'Claude Sonnet 4', 'GPT-4o', 2, '🤝', 'teal', 'sales'),
  currentTask: 'Reviewing enterprise deal pipeline', progress: 55, dailyBudget: 55,
  metrics: [{ label: 'Pipeline', value: '$240K' }, { label: 'Deals', value: 14 }, { label: 'Win Rate', value: '68%' }],
  lastAction: 'Enterprise deal #1023 escalated to ExecOps Head', lastActionTime: '4m ago',
  logs: [
    { timestamp: '10:15:00', message: 'Enterprise pipeline review completed', type: 'info' },
    { timestamp: '09:50:00', message: 'Product feedback pattern routed to Engineering Head', type: 'info' },
  ],
};

const dept5Workers: Agent[] = [
  a('sales-ai', 'Sales AI', 'CRM lead pipelines, custom proposals, enterprise sequences',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '💼', 'teal', 'sales', 'sales-head-ai'),
  a('customer-support-ai', 'Customer AI', 'Ticket resolution, conversational FAQs, automated low-risk resolution',
    'worker', 'Claude Sonnet 4', 'Claude Haiku 4.5', 2, '💬', 'emerald', 'sales', 'sales-head-ai'),
  a('research-ai', 'Research AI', 'Market intelligence, competitor footprinting, technology scouting',
    'worker', 'Claude Opus 4', 'GPT-4o', 3, '🔍', 'violet', 'sales', 'sales-head-ai'),
  a('comp-intel-ai', 'Competitive Intel AI', 'Ad library monitoring, competitor roadmap tracking',
    'worker', 'Claude Sonnet 4', 'GPT-4o', 2, '🕵️', 'amber', 'sales', 'sales-head-ai'),
  a('knowledge-ai', 'Knowledge AI', 'Vector database embedding syncs, corporate SOP indexing',
    'worker', 'Claude Haiku 4.5', 'Gemini 2.0 Flash', 3, '📚', 'indigo', 'sales', 'sales-head-ai'),
];

// ─── Growth Architect (Orchestrator) ───────────────────────────────
const growthArchitect: Agent = {
  ...a(
    'growth-architect', 'Growth Architect',
    'Sets strategy toward $1B valuation. Calculates valuation hourly using configurable formula. Tracks milestones (Seed → IPO). Generates growth recommendations. Runs autonomously at L4+ trust level.',
    'orchestrator', 'Claude Opus 4', 'GPT-4o', 3, '🧠', 'cyan',
  ),
  currentTask: 'Calculating current valuation and growth trajectory',
  progress: 30, dailyBudget: 75,
  metrics: [{ label: 'Valuation', value: '$0' }, { label: 'Multiple', value: '8x' }, { label: 'Progress', value: '0%' }],
  lastAction: 'Growth engine initialized — awaiting revenue data', lastActionTime: 'Just now',
  logs: [
    { timestamp: new Date().toTimeString().slice(0, 8), message: 'Growth Architect deployed — monitoring valuation', type: 'info' },
  ],
};

// ─── All Agents ────────────────────────────────────────────────────
export const ALL_AGENTS: Agent[] = [
  masterOrchestrator,
  growthArchitect,
  dept1Head, ...dept1Workers,
  dept2Head, ...dept2Workers,
  dept3Head, ...dept3Workers,
  dept4Head, ...dept4Workers,
  dept5Head, ...dept5Workers,
];

export const AGENT_COUNT = ALL_AGENTS.length; // 38

export function getDepartmentHeads(): Agent[] {
  return ALL_AGENTS.filter(a => a.tier === 'head');
}

export function getWorkersByDepartment(deptId: string): Agent[] {
  return ALL_AGENTS.filter(a => a.departmentId === deptId && a.tier === 'worker');
}

export function getWorkersByHead(headId: string): Agent[] {
  return ALL_AGENTS.filter(a => a.departmentHeadId === headId);
}