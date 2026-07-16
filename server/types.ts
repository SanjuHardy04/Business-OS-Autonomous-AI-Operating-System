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

export type DepartmentId = 'exec-ops' | 'sec-risk' | 'engineering' | 'marketing' | 'sales' | 'resilience';

export const DEPARTMENTS: { id: DepartmentId; name: string; icon: string }[] = [
  { id: 'exec-ops', name: 'Executive & Financial Operations', icon: '' },
  { id: 'sec-risk', name: 'Security, Risk & Compliance', icon: '' },
  { id: 'engineering', name: 'Core Engineering & Product Delivery', icon: '' },
  { id: 'marketing', name: 'Marketing, Growth & Analytics', icon: '' },
  { id: 'sales', name: 'Sales, Intelligence & Support', icon: '' },
  { id: 'resilience', name: 'Resilience & Self-Healing', icon: '' },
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
  status: 'active' | 'paused' | 'killed' | 'error' | 'degraded' | 'offline';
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
}

export interface Log {
  timestamp: string;
  department: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'security' | 'cost' | 'approval';
  color: string;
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


