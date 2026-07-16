export type IncidentSeverity = 'sev-1-critical' | 'sev-2-high' | 'sev-3-medium' | 'sev-4-low';

export type IncidentStatus = 'detected' | 'diagnosing' | 'fixing' | 'verifying' | 'resolved' | 'rolled_back' | 'escalated';

export type DiagnosisConfidence = 'high' | 'medium' | 'low';

export type FixRiskLevel = 'safe' | 'medium' | 'dangerous';

export type AgentAutonomyLevel = 1 | 2 | 3 | 4 | 5;

export interface Diagnosis {
  id: string;
  agentId: string;
  problem: string;
  rootCause: string;
  location: { file: string; line: number };
  confidence: DiagnosisConfidence;
  detectedAt: string;
  prescription: FixPrescription[];
  riskLevel: FixRiskLevel;
  traceId?: string;
}

export interface FixPrescription {
  id: string;
  action: string;
  description: string;
  riskLevel: FixRiskLevel;
  rollbackInstructions?: string;
  timeoutMs: number;
}

export interface Incident {
  id: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string;
  affectedAgents: string[];
  detectedAt: string;
  diagnosedAt?: string;
  resolvedAt?: string;
  diagnosis?: Diagnosis;
  timeline: TimelineEntry[];
  postMortem?: PostMortem;
}

export interface TimelineEntry {
  timestamp: string;
  agentId: string;
  action: string;
  details: string;
}

export interface PostMortem {
  incidentId: string;
  rootCause: string;
  timeline: string;
  impact: string;
  fixApplied: string;
  preventionSteps: string[];
  lessonsLearned: string[];
  writtenAt: string;
}

export interface Prediction {
  id: string;
  type: 'memory' | 'disk' | 'performance' | 'connectivity' | 'agent' | 'pattern';
  title: string;
  description: string;
  confidence: number;
  estimatedTimeToImpact: string;
  recommendedAction: string;
  createdAt: string;
}

export interface AutopsyResult {
  caseId: string;
  file: string;
  line: number;
  functionName?: string;
  errorMessage: string;
  stackTrace: string;
  rootCause: string;
  chainOfEvents: string[];
  recommendedFix: string;
  confidence: number;
}

export interface ChaosExperiment {
  id: string;
  type: string;
  description: string;
  status: 'running' | 'passed' | 'failed' | 'aborted';
  startedAt: string;
  completedAt?: string;
  results?: {
    detectionTimeMs: number;
    diagnosisTimeMs: number;
    fixTimeMs: number;
    dataLoss: boolean;
    userImpact: string;
    resilienceScore: number;
  };
  weaknesses: string[];
  recommendations: string[];
}

export interface SubsystemHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'down' | 'unknown';
  latencyMs: number;
  lastCheck: string;
  error?: string;
}

export interface SystemSnapshot {
  timestamp: string;
  subsystems: SubsystemHealth[];
  memory: { usedPercent: number; totalMb: number; freeMb: number };
  cpu: { percent: number };
  disk: { usedPercent: number; freeGb: number };
  agentStatuses: { agentId: string; alive: boolean; lastHeartbeat: string }[];
  recentErrors: { count24h: number; count1h: number; topModule: string };
}
