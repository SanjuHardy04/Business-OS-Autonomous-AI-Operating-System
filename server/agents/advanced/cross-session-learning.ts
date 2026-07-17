import { randomUUID } from 'crypto';

export type LearningCategory = 'tool_usage' | 'prompt_pattern' | 'error_recovery' | 'workflow' | 'general';

export const LEARNING_CATEGORIES: LearningCategory[] = ['tool_usage', 'prompt_pattern', 'error_recovery', 'workflow', 'general'];

export const LEARNING_CATEGORY_LABELS: Record<LearningCategory, string> = {
  tool_usage: 'Tool Usage',
  prompt_pattern: 'Prompt Pattern',
  error_recovery: 'Error Recovery',
  workflow: 'Workflow',
  general: 'General',
};

export interface LearningItem {
  id: string;
  sourceAgentId: string;
  title: string;
  description: string;
  category: LearningCategory;
  tags: string[];
  content: string;
  shared: boolean;
  successRate: number;
  ratingCount: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLearningInput {
  sourceAgentId: string;
  title: string;
  description: string;
  category: LearningCategory;
  tags: string[];
  content: string;
  shared?: boolean;
}

export interface LearningSearchResult {
  items: LearningItem[];
  total: number;
  query: string;
}

export interface LearningStats {
  totalLearnings: number;
  sharedLearnings: number;
  topCategories: { category: LearningCategory; count: number }[];
  avgSuccessRate: number;
  totalApplications: number;
  agentsWithLearnings: number;
}

const MAX_HISTORY = 1000;
const STALE_AFTER_DAYS = 90;
const LOW_SUCCESS_THRESHOLD = 0.2;
const MIN_USAGE_FOR_STALE = 3;

export class CrossSessionLearningEngine {
  private items = new Map<string, LearningItem>();

  private generateId(): string {
    return randomUUID().slice(0, 8);
  }

  recordLearning(input: CreateLearningInput): LearningItem {
    const item: LearningItem = {
      id: this.generateId(),
      sourceAgentId: input.sourceAgentId,
      title: input.title,
      description: input.description,
      category: input.category,
      tags: input.tags,
      content: input.content,
      shared: input.shared ?? true,
      successRate: 0,
      ratingCount: 0,
      usageCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.items.set(item.id, item);
    this.trimIfNeeded();
    return item;
  }

  recordBatchLearnings(inputs: CreateLearningInput[]): LearningItem[] {
    return inputs.map(i => this.recordLearning(i));
  }

  getLearning(id: string): LearningItem | undefined {
    return this.items.get(id);
  }

  searchLearnings(query: string, options?: { category?: LearningCategory; tags?: string[]; sharedOnly?: boolean; agentId?: string; limit?: number; offset?: number }): LearningSearchResult {
    const q = query.toLowerCase();
    let results = Array.from(this.items.values());

    if (options?.sharedOnly) {
      results = results.filter(i => i.shared);
    }
    if (options?.agentId) {
      results = results.filter(i => i.sourceAgentId === options.agentId);
    }
    if (options?.category) {
      results = results.filter(i => i.category === options.category);
    }
    if (options?.tags && options.tags.length > 0) {
      results = results.filter(i => options.tags!.some(t => i.tags.includes(t)));
    }

    results = results.filter(i =>
      i.title.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      i.content.toLowerCase().includes(q) ||
      i.tags.some(t => t.toLowerCase().includes(q))
    );

    results.sort((a, b) => b.successRate - a.successRate || b.usageCount - a.usageCount);

    const total = results.length;
    const limit = options?.limit ?? 10;
    const offset = options?.offset ?? 0;
    const items = results.slice(offset, offset + limit);

    return { items, total, query };
  }

  applyLearning(id: string, agentId: string): { learning: LearningItem | undefined; applied: boolean } {
    const item = this.items.get(id);
    if (!item) {
      return { learning: undefined, applied: false };
    }
    item.usageCount++;
    item.updatedAt = new Date().toISOString();
    return { learning: item, applied: true };
  }

  rateLearning(id: string, success: boolean): LearningItem | undefined {
    const item = this.items.get(id);
    if (!item) return undefined;
    const total = item.ratingCount;
    const currentScore = item.successRate * total;
    const newTotal = total + 1;
    const newScore = (currentScore + (success ? 1 : 0)) / newTotal;
    item.successRate = Math.round(newScore * 100) / 100;
    item.ratingCount = newTotal;
    item.updatedAt = new Date().toISOString();
    return item;
  }

  getLearningsForAgent(agentId: string): LearningItem[] {
    return Array.from(this.items.values()).filter(i => i.sourceAgentId === agentId);
  }

  getSharedLearnings(category?: LearningCategory): LearningItem[] {
    let results = Array.from(this.items.values()).filter(i => i.shared);
    if (category) {
      results = results.filter(i => i.category === category);
    }
    return results.sort((a, b) => b.successRate - a.successRate || b.usageCount - a.usageCount);
  }

  getLearningsByCategory(category: LearningCategory): LearningItem[] {
    return Array.from(this.items.values()).filter(i => i.category === category);
  }

  getAllCategories(): { category: LearningCategory; count: number }[] {
    const counts = new Map<LearningCategory, number>();
    for (const item of this.items.values()) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }

  getStats(): LearningStats {
    const all = Array.from(this.items.values());
    if (all.length === 0) {
      return { totalLearnings: 0, sharedLearnings: 0, topCategories: [], avgSuccessRate: 0, totalApplications: 0, agentsWithLearnings: 0 };
    }
    const shared = all.filter(i => i.shared).length;
    const topCategories = this.getAllCategories().slice(0, 5);
    const avgSuccessRate = Math.round((all.reduce((sum, i) => sum + i.successRate, 0) / all.length) * 100) / 100;
    const totalApplications = all.reduce((sum, i) => sum + i.usageCount, 0);
    const uniqueAgents = new Set(all.map(i => i.sourceAgentId)).size;
    return { totalLearnings: all.length, sharedLearnings: shared, topCategories, avgSuccessRate, totalApplications, agentsWithLearnings: uniqueAgents };
  }

  pruneStaleLearnings(): { removed: number; kept: number } {
    const now = Date.now();
    const staleAfterMs = STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
    let removed = 0;
    for (const [id, item] of this.items) {
      const age = now - new Date(item.updatedAt).getTime();
      const isOld = age > staleAfterMs;
      const lowSuccess = item.successRate <= LOW_SUCCESS_THRESHOLD && item.usageCount >= MIN_USAGE_FOR_STALE;
      if (isOld && lowSuccess) {
        this.items.delete(id);
        removed++;
      }
    }
    return { removed, kept: this.items.size };
  }

  removeLearning(id: string): boolean {
    return this.items.delete(id);
  }

  updateSharing(id: string, shared: boolean): LearningItem | undefined {
    const item = this.items.get(id);
    if (!item) return undefined;
    item.shared = shared;
    item.updatedAt = new Date().toISOString();
    return item;
  }

  clearAll(): void {
    this.items.clear();
  }

  exportData(): string {
    return JSON.stringify(Array.from(this.items.entries()));
  }

  importData(json: string): void {
    try {
      const entries: [string, LearningItem][] = JSON.parse(json);
      this.items = new Map(entries);
    } catch {
      throw new Error('Invalid learning data format');
    }
  }

  private trimIfNeeded(): void {
    if (this.items.size > MAX_HISTORY) {
      const sorted = Array.from(this.items.values())
        .sort((a, b) => {
          const aScore = a.successRate * a.usageCount;
          const bScore = b.successRate * b.usageCount;
          return aScore - bScore;
        });
      const toRemove = this.items.size - MAX_HISTORY;
      for (let i = 0; i < toRemove; i++) {
        this.items.delete(sorted[i].id);
      }
    }
  }
}

export const crossSessionLearning = new CrossSessionLearningEngine();
