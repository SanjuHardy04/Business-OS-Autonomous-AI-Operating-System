import { logger } from '../observability/logger';
import {
  ClassificationRequest, ClassificationResult, ApprovalRequest,
  DecisionLevel, RiskLevel, APPROVAL_STATUSES,
  generateApprovalId, MAX_RATE_PER_HOUR,
} from './types';
import { classifyDecision } from './classifier';
import { addApproval as storeAddApproval, getPendingApprovals, updateApprovalStatus, recordTraining, getRateCount, getApproval, storeEscalation } from './store';
import { MINUTE_MS } from '../constants';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('approval-engine', `[${ts}] [${level}] ${msg}${extraStr}`);
}

export interface EngineResult {
  requiresApproval: boolean;
  approval: ApprovalRequest | null;
  classification: ClassificationResult;
  blocked: boolean;
  message: string;
}

export function buildApprovalRequest(
  req: ClassificationRequest,
  classification: ClassificationResult
): ApprovalRequest {
  const now = new Date().toISOString();
  const id = generateApprovalId();

  const risks: string[] = [];
  if (classification.riskScore > 70) {
    risks.push(`Risk score ${classification.riskScore}/100 — exercise caution`);
  }
  if (req.amount && req.amount >= 100) {
    risks.push(`Financial impact: $${req.amount.toFixed(2)}`);
  }
  if (classification.level === 'L3') {
    risks.push('L3 classified — founder must decide, no auto-pathway');
  }
  if (req.contextFlags?.customerFacing) {
    risks.push('Customer-facing action — reputation impact');
  }
  if (req.isReversible === false) {
    risks.push('Non-reversible action — no rollback possible');
  }

  const alternatives: string[] = [];
  if (req.amount && req.amount > 0) {
    alternatives.push(`Reduce amount to under $100 for auto-approval`);
    alternatives.push(`Split into smaller phases with checkpoints`);
  }
  if (req.contextFlags?.customerFacing) {
    alternatives.push(`Route through pre-approved SOP template`);
  }
  alternatives.push(`Defer decision for ${classification.riskScore > 70 ? '4' : '24'} hours`);

  const expiresAt = new Date(Date.now() + (classification.riskLevel === 'critical' ? 1 : 4) * 60 * 60 * 1000).toISOString();

  const recommendation = getRecommendation(classification, req);

  return {
    id,
    agentId: req.agentId,
    agentName: req.agentName || req.agentId,
    department: req.department || 'Unknown',
    action: req.action,
    description: req.description || '',
    category: classification.decisionCategory,
    level: classification.level,
    riskLevel: classification.riskLevel,
    riskScore: classification.riskScore,
    confidence: classification.confidence,
    estimatedCost: req.amount ?? 0,
    amount: req.amount,
    recommendation,
    recommendationRationale: classification.reason,
    alternatives,
    risks,
    rollbackPlan: buildRollbackPlan(req, classification),
    resourceIds: req.resourceIds ?? [],
    status: 'pending',
    createdAt: now,
    expiresAt,
    escalationCount: 0,
  };
}

function getRecommendation(
  classification: ClassificationResult,
  req: ClassificationRequest
): 'approve' | 'reject' | 'review-carefully' {
  if (classification.riskScore >= 90) return 'review-carefully';
  if (classification.riskScore >= 70) return 'review-carefully';
  if (classification.confidence >= 92 && classification.riskScore < 40) return 'approve';
  if (classification.confidence >= 85 && req.amount && req.amount < 50) return 'approve';
  if (classification.riskLevel === 'critical' || classification.level === 'L3') return 'review-carefully';
  return 'approve';
}

function buildRollbackPlan(req: ClassificationRequest, classification: ClassificationResult): string {
  if (req.isReversible === false) return 'No rollback possible — non-reversible action. Requires manual intervention.';
  if (classification.decisionCategory === 'spending') return 'Cancel transaction within 60 minutes. Contact provider for reversal.';
  if (classification.decisionCategory === 'deployment') return 'Rollback to previous version via deployment pipeline. Estimated time: 5 minutes.';
  if (classification.decisionCategory === 'customer-comm') return 'Send follow-up correction message. Customer support can override within 24 hours.';
  if (classification.decisionCategory === 'data-access') return 'Revoke access token. Audit trail logged for reversal.';
  if (classification.decisionCategory === 'configuration') return 'Revert to previous configuration snapshot.';
  if (classification.decisionCategory === 'agent-control') return 'Reactivate agent via dashboard. System will resume from last checkpoint.';
  return 'Review and reverse action manually. Impact is contained.';
}

export async function processDecision(
  req: ClassificationRequest
): Promise<EngineResult> {
  try {
    const classification = classifyDecision(req);

    if (!classification.requiresApproval) {
      return {
        requiresApproval: false,
        approval: null,
        classification,
        blocked: false,
        message: `L1 auto-approved: ${classification.reason}`,
      };
    }

    if (classification.level === 'L3') {
      return {
        requiresApproval: true,
        approval: null,
        classification,
        blocked: true,
        message: `L3 blocked — founder must decide: ${classification.reason}`,
      };
    }

    const rateCount = getRateCount();
    if (rateCount >= MAX_RATE_PER_HOUR) {
      return {
        requiresApproval: true,
        approval: null,
        classification,
        blocked: true,
        message: `Rate limit exceeded (${rateCount}/${MAX_RATE_PER_HOUR} per hour). Please wait before submitting more approvals.`,
      };
    }

    const approval = buildApprovalRequest(req, classification);
    const stored = await storeAddApproval(approval);

    if (!stored) {
      return {
        requiresApproval: true,
        approval: null,
        classification,
        blocked: true,
        message: 'Failed to create approval request — storage error. Please try again.',
      };
    }

    log('INFO', `Approval created: ${approval.id}`, {
      agent: req.agentId,
      action: req.action.slice(0, 80),
      level: classification.level,
      riskScore: classification.riskScore,
    });

    return {
      requiresApproval: true,
      approval: stored,
      classification,
      blocked: false,
      message: `L2 approval request created (ID: ${approval.id}). Waiting for founder.`,
    };
  } catch (err) {
    log('ERROR', 'processDecision failed', { error: err instanceof Error ? err.message : String(err) });
    return {
      requiresApproval: true,
      approval: null,
      classification: {
        level: 'L3',
        reason: 'Engine error — defaulting to L3 safe mode.',
        riskLevel: 'critical',
        riskScore: 99,
        decisionCategory: 'other',
        confidence: 0,
        requiresApproval: true,
      },
      blocked: true,
      message: 'Approval engine error — action blocked for safety.',
    };
  }
}

export async function handleFounderDecision(
  approvalId: string,
  decision: 'approve' | 'reject',
  founderNote?: string
): Promise<{ success: boolean; message: string; undoWindowMs: number }> {
  const result = await updateApprovalStatus(approvalId, decision === 'approve' ? 'approved' : 'rejected', founderNote);

  if (!result) {
    return { success: false, message: 'Approval not found or already decided.', undoWindowMs: 0 };
  }

  if (decision === 'approve') {
    log('INFO', `Approval ${approvalId} approved`, { note: founderNote });
    return {
      success: true,
      message: `Approved. The agent will execute "${result.action}".`,
      undoWindowMs: MINUTE_MS,
    };
  }

  log('INFO', `Approval ${approvalId} rejected`, { note: founderNote });
  return {
    success: true,
    message: 'Rejected. Agent notified to abort.',
    undoWindowMs: 0,
  };
}

export async function handleUndo(approvalId: string): Promise<{ success: boolean; message: string }> {
  const approval = await getApprovalById(approvalId);
  if (!approval) return { success: false, message: 'Approval not found.' };
  if (approval.status !== 'approved') return { success: false, message: 'Only approved decisions can be undone.' };
  if (!approval.decidedAt) return { success: false, message: 'No decision timestamp found.' };

  const elapsed = Date.now() - new Date(approval.decidedAt).getTime();
  if (elapsed > MINUTE_MS) {
    return { success: false, message: 'Undo window expired (60 seconds). Manual reversal required.' };
  }

  const result = await updateApprovalStatus(approvalId, 'undone', undefined);
  if (!result) return { success: false, message: 'Failed to undo — storage error.' };

  log('WARN', `Approval ${approvalId} undone within undo window`);
  return { success: true, message: 'Decision undone. Agent notified to abort execution.' };
}

async function getApprovalById(id: string): Promise<ApprovalRequest | undefined> {
  return getApproval(id);
}

export async function escalateStaleApprovals(): Promise<number> {
  const pending = getPendingApprovals();
  const now = Date.now();
  let escalated = 0;

  for (const appr of pending) {
    if (appr.status !== 'pending') continue;
    if (!appr.expiresAt) continue;
    const expiresAt = new Date(appr.expiresAt).getTime();
    const age = now - new Date(appr.createdAt).getTime();
    const ageHours = age / (1000 * 60 * 60);

    if (now > expiresAt) {
      const updated = await updateApprovalStatus(
        appr.id,
        'expired',
        `Auto-expired after ${Math.round(ageHours)}h without founder response.`
      );
      if (updated) {
        log('WARN', `Approval ${appr.id} expired (${Math.round(ageHours)}h)`);
        escalated++;
      }
    } else if (ageHours > 2 && appr.escalationCount < 3) {
      await updateApprovalStatus(appr.id, appr.status, undefined);
      await storeEscalation(appr.id);
      log('WARN', `Approval ${appr.id} escalated (attempt ${appr.escalationCount + 1}/${3})`);
      escalated++;
    }
  }

  return escalated;
}
