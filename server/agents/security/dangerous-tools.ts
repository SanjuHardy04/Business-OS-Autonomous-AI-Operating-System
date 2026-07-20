import { ShieldEngine } from '../../shields/shield-engine';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface DangerousRule {
  pattern: string;
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  reason: string;
}

export interface ApprovalRequest {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  agentId: string;
  riskLevel: RiskLevel;
  reason: string;
  requestedAt: string;
  expiresAt: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy?: string;
  decidedAt?: string;
  matchedRule: string;
}

export interface DangerousGuardConfig {
  rules: DangerousRule[];
  approvalTimeoutMs: number;
  autoBlockOnTimeout: boolean;
}

export interface ToolRiskResult {
  safe: boolean;
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  matchedRule?: string;
  reason?: string;
}

const DEFAULT_RULES: DangerousRule[] = [
  { pattern: 'delete_*', riskLevel: 'high', requiresApproval: true, reason: 'Permanently deletes data' },
  { pattern: 'drop_*', riskLevel: 'critical', requiresApproval: true, reason: 'Drops database objects' },
  { pattern: 'truncate_*', riskLevel: 'critical', requiresApproval: true, reason: 'Truncates data' },
  { pattern: 'rm_rf', riskLevel: 'critical', requiresApproval: true, reason: 'Recursive forced deletion' },
  { pattern: 'shutdown_*', riskLevel: 'critical', requiresApproval: true, reason: 'Shuts down infrastructure' },
  { pattern: 'restart_*', riskLevel: 'high', requiresApproval: true, reason: 'Restarts infrastructure' },
  { pattern: 'write_api_key', riskLevel: 'critical', requiresApproval: true, reason: 'Modifies API credentials' },
  { pattern: 'payment_*', riskLevel: 'critical', requiresApproval: true, reason: 'Financial transaction' },
  { pattern: 'refund_*', riskLevel: 'critical', requiresApproval: true, reason: 'Financial refund' },
  { pattern: 'charge_*', riskLevel: 'critical', requiresApproval: true, reason: 'Financial charge' },
  { pattern: 'send_email', riskLevel: 'medium', requiresApproval: false, reason: 'Sends email' },
  { pattern: 'execute_sql', riskLevel: 'high', requiresApproval: true, reason: 'Executes raw SQL' },
  { pattern: 'write_file', riskLevel: 'medium', requiresApproval: false, reason: 'Writes to filesystem' },
  { pattern: 'deploy_*', riskLevel: 'critical', requiresApproval: true, reason: 'Deploys code to production' },
  { pattern: 'eval_*', riskLevel: 'critical', requiresApproval: true, reason: 'Evaluates dynamic code' },
];

const TIMEOUT_MS = 300000;

function matchGlob(pattern: string, toolName: string): boolean {
  if (pattern === '*') return true;
  if (!pattern.includes('*')) return pattern === toolName;
  const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
  return regex.test(toolName);
}

function generateId(): string {
  return `approval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export class DangerousToolGuard {
  private rules: DangerousRule[];
  private approvalRequests = new Map<string, ApprovalRequest>();
  private config: { approvalTimeoutMs: number; autoBlockOnTimeout: boolean };

  constructor(config?: Partial<DangerousGuardConfig>) {
    this.rules = [...DEFAULT_RULES];
    this.config = {
      approvalTimeoutMs: config?.approvalTimeoutMs ?? TIMEOUT_MS,
      autoBlockOnTimeout: config?.autoBlockOnTimeout ?? true,
    };
  }

  setRules(rules: DangerousRule[]): void {
    ShieldEngine.getInstance().checkSeal();
    this.rules = [...rules];
  }

  addRule(rule: DangerousRule): void {
    ShieldEngine.getInstance().checkSeal();
    this.rules.push(rule);
  }

  getRules(): DangerousRule[] {
    return [...this.rules];
  }

  assessTool(toolName: string): ToolRiskResult {
    for (const rule of this.rules) {
      if (matchGlob(rule.pattern, toolName)) {
        return {
          safe: !rule.requiresApproval,
          riskLevel: rule.riskLevel,
          requiresApproval: rule.requiresApproval,
          matchedRule: rule.pattern,
          reason: rule.reason,
        };
      }
    }
    return { safe: true, riskLevel: 'low', requiresApproval: false };
  }

  getRiskLevel(toolName: string): RiskLevel {
    return this.assessTool(toolName).riskLevel;
  }

  requiresApproval(toolName: string): boolean {
    return this.assessTool(toolName).requiresApproval;
  }

  requestApproval(agentId: string, toolName: string, args: Record<string, unknown>): ApprovalRequest {
    const assessment = this.assessTool(toolName);
    const now = Date.now();

    const request: ApprovalRequest = {
      id: generateId(),
      toolName,
      args: { ...args },
      agentId,
      riskLevel: assessment.riskLevel,
      reason: assessment.reason || 'No reason provided',
      requestedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.config.approvalTimeoutMs).toISOString(),
      status: 'pending',
      matchedRule: assessment.matchedRule || 'unknown',
    };

    this.approvalRequests.set(request.id, request);
    return { ...request, args: { ...args } };
  }

  approve(requestId: string, decidedBy?: string): boolean {
    const req = this.approvalRequests.get(requestId);
    if (!req || req.status !== 'pending') return false;
    req.status = 'approved';
    req.decidedBy = decidedBy || 'human';
    req.decidedAt = new Date().toISOString();
    return true;
  }

  reject(requestId: string, decidedBy?: string): boolean {
    const req = this.approvalRequests.get(requestId);
    if (!req || req.status !== 'pending') return false;
    req.status = 'rejected';
    req.decidedBy = decidedBy || 'human';
    req.decidedAt = new Date().toISOString();
    return true;
  }

  getApprovalStatus(requestId: string): ApprovalRequest | undefined {
    const req = this.approvalRequests.get(requestId);
    if (!req) return undefined;

    if (req.status === 'pending' && Date.now() > new Date(req.expiresAt).getTime()) {
      if (this.config.autoBlockOnTimeout) {
        req.status = 'rejected';
        req.decidedBy = 'system';
        req.decidedAt = new Date().toISOString();
      }
    }

    return { ...req, args: { ...req.args } };
  }

  listPendingApprovals(): ApprovalRequest[] {
    const pending: ApprovalRequest[] = [];
    for (const req of this.approvalRequests.values()) {
      if (req.status === 'pending') {
        pending.push({ ...req, args: { ...req.args } });
      }
    }
    return pending;
  }

  listApprovalHistory(): ApprovalRequest[] {
    return [...this.approvalRequests.values()].map(r => ({ ...r, args: { ...r.args } }));
  }

  clearExpired(): number {
    let cleared = 0;
    const now = Date.now();
    for (const [id, req] of this.approvalRequests) {
      if (req.status === 'pending' && now > new Date(req.expiresAt).getTime()) {
        this.approvalRequests.delete(id);
        cleared++;
      }
    }
    return cleared;
  }

  health(): { rules: number; pendingApprovals: number; totalRequests: number } {
    const pending = [...this.approvalRequests.values()].filter(r => r.status === 'pending').length;
    return {
      rules: this.rules.length,
      pendingApprovals: pending,
      totalRequests: this.approvalRequests.size,
    };
  }
}
