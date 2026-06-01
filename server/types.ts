export interface Metric {
  label: string;
  value: string | number;
}

export interface AgentLog {
  timestamp: string;
  message: string;
  type?: string;
}

export type AgentTier = 'orchestrator' | 'head' | 'worker';

export type DepartmentId = 'exec-ops' | 'sec-risk' | 'engineering' | 'marketing' | 'sales';

export const DEPARTMENTS: { id: DepartmentId; name: string; icon: string }[] = [
  { id: 'exec-ops', name: 'Executive & Financial Operations', icon: '🏢' },
  { id: 'sec-risk', name: 'Security, Risk & Compliance', icon: '🛡️' },
  { id: 'engineering', name: 'Core Engineering & Product Delivery', icon: '⚙️' },
  { id: 'marketing', name: 'Marketing, Growth & Analytics', icon: '📈' },
  { id: 'sales', name: 'Sales, Intelligence & Support', icon: '🤝' },
];

export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  backupModel: string;
  autonomyLevel: 1 | 2 | 3;
  tier: AgentTier;
  departmentId?: DepartmentId;
  departmentHeadId?: string;
  status: 'active' | 'paused' | 'killed' | 'error' | 'degraded';
  currentTask: string;
  progress: number;
  metrics: Metric[];
  costToday: number;
  dailyBudget: number;
  lastAction: string;
  lastActionTime: string;
  logs: AgentLog[];
  icon: string;
  accentColor: string;
  useSystemKey?: boolean;
  apiKey?: string;
  organizationId?: string;
}

export interface Log {
  timestamp: string;
  department: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'security' | 'cost' | 'approval';
  color: string;
  organizationId?: string;
}

export interface Approval {
  id: string;
  department: string;
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  action: string;
  summary: string;
  costImpact: string;
  confidence: number;
  details: string;
  risks: string;
  alternatives: string;
  rollbackPlan: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  organizationId: string;
  email: string;
  fullName: string;
  role: 'admin' | 'member' | 'viewer';
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
}

export interface Subscription {
  id: string;
  organizationId: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  status: 'active' | 'canceled' | 'past_due' | 'trialing';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
}

export const DEFAULT_ORG_ID = 'default-org';
