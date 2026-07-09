export interface AgentAssemblyContext {
  agentId: string;
  agentName: string;
  agentRole: string;
  agentDepartment: string;
  agentTier: number;
  agentModel: string;
  agentAutonomy: string;
}

export const seedAgentContexts: AgentAssemblyContext[] = [
  { agentId: 'master-orchestrator', agentName: 'Master Orchestrator', agentRole: 'System Orchestrator', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'growth-architect', agentName: 'Growth Architect', agentRole: 'Growth Architect', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'execops-head-ai', agentName: 'Executive Operations Head', agentRole: 'Head of Operations', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'ceo-ai', agentName: 'CEO AI', agentRole: 'Chief Executive Officer', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'cfo-ai', agentName: 'CFO AI', agentRole: 'Chief Financial Officer', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'cto-ai', agentName: 'CTO AI', agentRole: 'Chief Technology Officer', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'finops-ai', agentName: 'FinOps AI', agentRole: 'Financial Operations', agentDepartment: 'exec-ops', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'vendor-ai', agentName: 'Vendor AI', agentRole: 'Vendor Management', agentDepartment: 'exec-ops', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'secrisk-head-ai', agentName: 'Security & Risk Head', agentRole: 'Head of Security', agentDepartment: 'sec-risk', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'security-ai', agentName: 'Security AI', agentRole: 'Security Engineer', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'risk-ai', agentName: 'Risk AI', agentRole: 'Risk Analyst', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'compliance-ai', agentName: 'Compliance AI', agentRole: 'Compliance Officer', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'incident-ai', agentName: 'Incident AI', agentRole: 'Incident Responder', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'legal-ai', agentName: 'Legal AI', agentRole: 'Legal Counsel', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'eng-head-ai', agentName: 'Engineering Head', agentRole: 'Head of Engineering', agentDepartment: 'engineering', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'engineering-ai', agentName: 'Engineering AI', agentRole: 'Engineer', agentDepartment: 'engineering', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'infra-ai', agentName: 'Infrastructure AI', agentRole: 'Infrastructure Engineer', agentDepartment: 'engineering', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'voice-ai', agentName: 'Voice AI', agentRole: 'Voice Engineer', agentDepartment: 'engineering', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'supervised' },
  { agentId: 'qa-ai', agentName: 'QA AI', agentRole: 'Quality Assurance', agentDepartment: 'engineering', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'modeleval-ai', agentName: 'Model Eval AI', agentRole: 'Model Evaluator', agentDepartment: 'engineering', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'product-ai', agentName: 'Product AI', agentRole: 'Product Manager', agentDepartment: 'engineering', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'data-ai', agentName: 'Data AI', agentRole: 'Data Engineer', agentDepartment: 'engineering', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'mktg-head-ai', agentName: 'Marketing Head', agentRole: 'Head of Marketing', agentDepartment: 'marketing', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'marketing-ai', agentName: 'Marketing AI', agentRole: 'Marketing Lead', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'full' },
  { agentId: 'content-ai', agentName: 'Content AI', agentRole: 'Content Strategist', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'social-media-ai', agentName: 'Social Media AI', agentRole: 'Social Media Manager', agentDepartment: 'marketing', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'growth-ai', agentName: 'Growth AI', agentRole: 'Growth Marketer', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'full' },
  { agentId: 'analytics-ai', agentName: 'Analytics AI', agentRole: 'Marketing Analyst', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'creative-ai', agentName: 'Creative AI', agentRole: 'Creative Director', agentDepartment: 'marketing', agentTier: 4, agentModel: 'claude-sonnet-5', agentAutonomy: 'semi' },
  { agentId: 'reputation-ai', agentName: 'Reputation AI', agentRole: 'Reputation Manager', agentDepartment: 'marketing', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'psyche-marketing-ai', agentName: 'Psyche Marketing AI', agentRole: 'Psychology Marketing', agentDepartment: 'marketing', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'ai-influencer-creator', agentName: 'AI Influencer Creator', agentRole: 'Influencer Strategy', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'full' },
  { agentId: 'sales-head-ai', agentName: 'Sales Head', agentRole: 'Head of Sales', agentDepartment: 'sales', agentTier: 5, agentModel: 'claude-sonnet-5', agentAutonomy: 'full' },
  { agentId: 'sales-ai', agentName: 'Sales AI', agentRole: 'Sales Development', agentDepartment: 'sales', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'full' },
  { agentId: 'customer-support-ai', agentName: 'Customer Support AI', agentRole: 'Support Agent', agentDepartment: 'sales', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'research-ai', agentName: 'Research AI', agentRole: 'Sales Researcher', agentDepartment: 'sales', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'comp-intel-ai', agentName: 'Competitive Intel AI', agentRole: 'Competitive Intelligence', agentDepartment: 'sales', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi' },
  { agentId: 'knowledge-ai', agentName: 'Knowledge AI', agentRole: 'Knowledge Manager', agentDepartment: 'sales', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi' },
];
