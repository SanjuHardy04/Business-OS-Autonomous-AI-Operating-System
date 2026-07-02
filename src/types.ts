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

export interface Department {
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
  organizationId?: string;
}

export interface LiveLog {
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

export interface SecurityEvent {
  timestamp: string;
  category: 'KEY SCAN' | 'AUTH CHECK' | 'PROMPT GUARD' | 'AUDIT';
  message: string;
  severity: 'low' | 'medium' | 'high';
}

export interface RouteRule {
  taskType: string;
  primaryModel: string;
  fallback: string;
  costPer1k: string;
}
