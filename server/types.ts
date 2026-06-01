export interface Metric {
  label: string;
  value: string | number;
}

export interface AgentLog {
  timestamp: string;
  message: string;
  type?: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  backupModel: string;
  autonomyLevel: 1 | 2 | 3;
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
