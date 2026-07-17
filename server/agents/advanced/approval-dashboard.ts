import { randomUUID } from 'crypto';
import { z } from 'zod';
import { DangerousToolGuard } from '../security/dangerous-tools';
import {
  getPendingApprovals as getBusinessPending,
  getRecentHistory,
  getApproval as getBusinessApproval,
  updateApprovalStatus,
} from '../../approval/store';

export const DashboardConfigSchema = z.object({
  maxFeedItems: z.number().int().positive().default(500),
  autoRefreshMs: z.number().int().nonnegative().default(30000),
  enabled: z.boolean().default(true),
  logRetention: z.number().int().positive().default(1000),
});
export type DashboardConfig = z.infer<typeof DashboardConfigSchema>;

export const UnifiedApprovalItemSchema = z.object({
  id: z.string(),
  source: z.enum(['tool-guard', 'business']),
  agentId: z.string(),
  agentName: z.string().default(''),
  action: z.string(),
  description: z.string().default(''),
  riskLevel: z.enum(['low', 'medium', 'high', 'critical']),
  riskScore: z.number().min(0).max(100).default(50),
  status: z.string(),
  createdAt: z.string(),
  expiresAt: z.string().optional(),
  decidedAt: z.string().optional(),
  decidedBy: z.string().optional(),
  toolName: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  matchedRule: z.string().optional(),
  category: z.string().optional(),
  level: z.string().optional(),
  confidence: z.number().optional(),
  estimatedCost: z.number().optional(),
  recommendation: z.string().optional(),
  recommendationRationale: z.string().optional(),
  alternatives: z.array(z.string()).optional(),
  risks: z.array(z.string()).optional(),
  rollbackPlan: z.string().optional(),
  sourceData: z.unknown().optional(),
});
export type UnifiedApprovalItem = z.infer<typeof UnifiedApprovalItemSchema>;

export const LlmResponseReviewSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  agentName: z.string().default(''),
  prompt: z.string(),
  response: z.string(),
  toolCalls: z.array(z.object({ toolName: z.string(), args: z.record(z.string(), z.unknown()) })),
  reviewed: z.boolean().default(false),
  approved: z.boolean().default(false),
  reviewedAt: z.string().nullable().default(null),
  reviewedBy: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  createdAt: z.string(),
});
export type LlmResponseReview = z.infer<typeof LlmResponseReviewSchema>;

export const DashboardStatsSchema = z.object({
  totalPending: z.number().int().nonnegative(),
  totalDecided: z.number().int().nonnegative(),
  toolGuardPending: z.number().int().nonnegative(),
  businessPending: z.number().int().nonnegative(),
  approvedToday: z.number().int().nonnegative(),
  rejectedToday: z.number().int().nonnegative(),
  pendingReviews: z.number().int().nonnegative(),
  approvalRate: z.number().min(0).max(100),
});
export type DashboardStats = z.infer<typeof DashboardStatsSchema>;

export const DashboardHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  toolGuardInstances: z.number().int().nonnegative(),
  businessSystemAvailable: z.boolean(),
  pendingItems: z.number().int().nonnegative(),
  lastSyncAt: z.string().nullable(),
});
export type DashboardHealth = z.infer<typeof DashboardHealthSchema>;

export class ApprovalDashboardService {
  private config: DashboardConfig;
  private toolGuards: Map<string, DangerousToolGuard> = new Map();
  private llmReviews: Map<string, LlmResponseReview> = new Map();
  private lastSyncAt: string | null = null;

  constructor(config?: Partial<DashboardConfig>) {
    this.config = DashboardConfigSchema.parse(config ?? {});
  }

  getConfig(): DashboardConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<DashboardConfig>): DashboardConfig {
    this.config = DashboardConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerToolGuard(id: string, guard: DangerousToolGuard): void {
    this.toolGuards.set(id, guard);
  }

  removeToolGuard(id: string): boolean {
    return this.toolGuards.delete(id);
  }

  getToolGuard(id: string): DangerousToolGuard | undefined {
    return this.toolGuards.get(id);
  }

  getAllToolGuards(): { id: string; guard: DangerousToolGuard }[] {
    return Array.from(this.toolGuards.entries()).map(([id, guard]) => ({ id, guard }));
  }

  getUnifiedFeed(options?: { status?: string; source?: string; limit?: number; riskLevel?: string }): UnifiedApprovalItem[] {
    this.lastSyncAt = new Date().toISOString();
    const items: UnifiedApprovalItem[] = [];
    const limit = options?.limit ?? this.config.maxFeedItems;

    for (const [guardId, guard] of this.toolGuards) {
      const all = guard.listApprovalHistory();
      for (const req of all) {
        items.push(this.toUnifiedItem(req, 'tool-guard', guardId));
      }
    }

    try {
      const businessPending = getBusinessPending();
      for (const req of businessPending) {
        items.push(this.toBusinessUnifiedItem(req));
      }
      const businessHistory = getRecentHistory(100);
      for (const req of businessHistory) {
        if (items.some(i => i.id === req.id)) continue;
        items.push(this.toBusinessUnifiedItem(req));
      }
    } catch {
      // Business system unavailable
    }

    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let filtered = items;
    if (options?.status) {
      filtered = filtered.filter(i => i.status === options.status);
    }
    if (options?.source) {
      filtered = filtered.filter(i => i.source === options.source);
    }
    if (options?.riskLevel) {
      filtered = filtered.filter(i => i.riskLevel === options.riskLevel);
    }

    return filtered.slice(0, limit);
  }

  approve(itemId: string, source: 'tool-guard' | 'business', decidedBy?: string): boolean {
    if (source === 'tool-guard') {
      for (const [, guard] of this.toolGuards) {
        if (guard.approve(itemId, decidedBy)) return true;
      }
      return false;
    }
    updateApprovalStatus(itemId, 'approved', decidedBy);
    return true;
  }

  reject(itemId: string, source: 'tool-guard' | 'business', decidedBy?: string): boolean {
    if (source === 'tool-guard') {
      for (const [, guard] of this.toolGuards) {
        if (guard.reject(itemId, decidedBy)) return true;
      }
      return false;
    }
    updateApprovalStatus(itemId, 'rejected', decidedBy);
    return true;
  }

  createLlmReview(input: Omit<LlmResponseReview, 'id' | 'createdAt' | 'reviewed' | 'approved' | 'reviewedAt' | 'reviewedBy' | 'note'> & { agentName?: string }): LlmResponseReview {
    const review: LlmResponseReview = {
      ...input,
      agentName: input.agentName ?? '',
      id: randomUUID(),
      reviewed: false,
      approved: false,
      reviewedAt: null,
      reviewedBy: null,
      note: null,
      createdAt: new Date().toISOString(),
    };
    this.llmReviews.set(review.id, review);
    return { ...review };
  }

  getLlmReview(id: string): LlmResponseReview | undefined {
    return this.llmReviews.get(id);
  }

  getAllLlmReviews(options?: { reviewed?: boolean }): LlmResponseReview[] {
    let reviews = Array.from(this.llmReviews.values());
    if (options?.reviewed !== undefined) {
      reviews = reviews.filter(r => r.reviewed === options.reviewed);
    }
    return reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  reviewLlmResponse(id: string, approved: boolean, decidedBy?: string, note?: string): LlmResponseReview | undefined {
    const review = this.llmReviews.get(id);
    if (!review) return undefined;
    review.reviewed = true;
    review.approved = approved;
    review.reviewedAt = new Date().toISOString();
    review.reviewedBy = decidedBy ?? 'human';
    review.note = note ?? null;
    return { ...review };
  }

  getPendingLlmReviews(): LlmResponseReview[] {
    return this.getAllLlmReviews({ reviewed: false });
  }

  getStats(): DashboardStats {
    const toolGuardItems = this.collectAllToolGuardItems();
    const toolGuardPending = toolGuardItems.filter(r => r.status === 'pending').length;

    let businessPendingCount = 0;
    let businessHistory: any[] = [];
    try {
      businessPendingCount = getBusinessPending().length;
      businessHistory = getRecentHistory(100);
    } catch {
      // Business unavailable
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const approvedToday = businessHistory.filter((a: any) => a.status === 'approved' && (a.decidedAt ?? '') >= todayStart).length;
    const rejectedToday = businessHistory.filter((a: any) => a.status === 'rejected' && (a.decidedAt ?? '') >= todayStart).length;

    const totalApproved = toolGuardItems.filter(r => r.status === 'approved').length + businessHistory.filter((a: any) => a.status === 'approved').length;
    const totalRejected = toolGuardItems.filter(r => r.status === 'rejected').length + businessHistory.filter((a: any) => a.status === 'rejected').length;
    const totalDecided = totalApproved + totalRejected;
    const approvalRate = totalDecided > 0 ? Math.round((totalApproved / totalDecided) * 100) : 0;

    return {
      totalPending: toolGuardPending + businessPendingCount,
      totalDecided,
      toolGuardPending,
      businessPending: businessPendingCount,
      approvedToday,
      rejectedToday,
      pendingReviews: this.getPendingLlmReviews().length,
      approvalRate,
    };
  }

  getHealth(): DashboardHealth {
    const toolGuardCount = this.toolGuards.size;
    const stats = this.getStats();
    let businessAvailable = true;
    try {
      getBusinessPending();
    } catch {
      businessAvailable = false;
    }

    let status: DashboardHealth['status'] = 'healthy';
    if (toolGuardCount === 0 && !businessAvailable) status = 'critical';
    else if (toolGuardCount === 0) status = 'degraded';
    else if (!businessAvailable) status = 'degraded';

    return {
      status,
      toolGuardInstances: toolGuardCount,
      businessSystemAvailable: businessAvailable,
      pendingItems: stats.totalPending,
      lastSyncAt: this.lastSyncAt,
    };
  }

  exportData(): { config: DashboardConfig; llmReviews: LlmResponseReview[] } {
    return {
      config: { ...this.config },
      llmReviews: Array.from(this.llmReviews.values()).map(r => ({ ...r })),
    };
  }

  importData(data: { config?: DashboardConfig; llmReviews?: LlmResponseReview[] }): { reviewsImported: number } {
    let reviewsImported = 0;
    if (data.config) {
      this.config = DashboardConfigSchema.parse(data.config);
    }
    if (data.llmReviews) {
      for (const r of data.llmReviews) {
        const parsed = LlmResponseReviewSchema.parse(r);
        this.llmReviews.set(parsed.id, parsed);
        reviewsImported++;
      }
    }
    return { reviewsImported };
  }

  private toUnifiedItem(req: any, source: 'tool-guard' | 'business', guardId?: string): UnifiedApprovalItem {
    return {
      id: req.id,
      source,
      agentId: req.agentId ?? 'unknown',
      agentName: guardId ?? '',
      action: req.toolName ?? req.action ?? 'unknown',
      description: req.reason ?? '',
      riskLevel: req.riskLevel ?? 'medium',
      riskScore: this.riskLevelToScore(req.riskLevel),
      status: req.status ?? 'pending',
      createdAt: req.requestedAt ?? req.createdAt ?? new Date().toISOString(),
      expiresAt: req.expiresAt,
      decidedAt: req.decidedAt,
      decidedBy: req.decidedBy,
      toolName: req.toolName,
      args: req.args,
      matchedRule: req.matchedRule,
    };
  }

  private toBusinessUnifiedItem(req: any): UnifiedApprovalItem {
    return {
      id: req.id,
      source: 'business',
      agentId: req.agentId,
      agentName: req.agentName ?? '',
      action: req.action,
      description: req.description ?? '',
      riskLevel: req.riskLevel ?? 'medium',
      riskScore: req.riskScore ?? 50,
      status: req.status ?? 'pending',
      createdAt: req.createdAt,
      expiresAt: req.expiresAt,
      decidedAt: req.decidedAt,
      decidedBy: req.decidedBy,
      category: req.category,
      level: req.level,
      confidence: req.confidence,
      estimatedCost: req.estimatedCost,
      recommendation: req.recommendation,
      recommendationRationale: req.recommendationRationale,
      alternatives: req.alternatives,
      risks: req.risks,
      rollbackPlan: req.rollbackPlan,
    };
  }

  private collectAllToolGuardItems(): any[] {
    const items: any[] = [];
    for (const [, guard] of this.toolGuards) {
      items.push(...guard.listApprovalHistory());
    }
    return items;
  }

  private riskLevelToScore(level: string): number {
    switch (level) {
      case 'critical': return 90;
      case 'high': return 70;
      case 'medium': return 40;
      default: return 10;
    }
  }
}

export const approvalDashboardService = new ApprovalDashboardService();
