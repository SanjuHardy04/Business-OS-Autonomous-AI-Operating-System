export interface Metric {
  label: string;
  value: string | number;
}

export interface DepartmentLog {
  timestamp: string;
  message: string;
  type?: 'info' | 'warning' | 'error' | 'security' | 'cost';
}

export interface Department {
  id: string;
  name: string;
  role: string;
  model: string;
  backupModel: string;
  autonomyLevel: 1 | 2 | 3;
  tier?: 'orchestrator' | 'head' | 'worker';
  departmentId?: string;
  departmentHeadId?: string;
  status: 'active' | 'paused' | 'killed' | 'error' | 'degraded' | 'offline';
  currentTask: string;
  progress: number; // 0-100, or -1 for LIVE
  metrics: Metric[]; // max 3
  costToday: number;
  dailyBudget: number;
  lastAction: string;
  lastActionTime: string;
  logs: DepartmentLog[];
  icon: string; // Emoji name or lucide icon identifier
  accentColor: string; // Tailwind color e.g., 'teal' | 'violet' | 'amber' | 'emerald' | 'rose'
  useSystemKey?: boolean;
  apiKey?: string;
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
  details: string; // Full AI recommendation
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
