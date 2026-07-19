import type { ContextMessage } from './assembly';
import { ContextBudgetManager } from './budget';
import { ContextCompressor } from './compression';
import { ContextMaintenance } from './maintenance';
import { ConversationSearch } from './search';
import type { SearchOptions, SearchResult } from './search';

const COUNTER = (() => {
  let n = 0;
  return () => ++n;
})();

export interface VirtualContextConfig {
  agentId: string;
  maxTokens: number;
  activeWindowRatio?: number;
  compressionThreshold?: number;
}

export interface ArchivedSegment {
  id: string;
  summary: string;
  originalCount: number;
  originalTokens: number;
  compressedTokens: number;
  timestamp: string;
  messages: ContextMessage[];
}

export interface VirtualContextStats {
  activeWindowSize: number;
  archivedCount: number;
  totalTokens: number;
  budgetLevel: string;
  compressionRatio: number;
  lastMaintained: string | null;
}

export class VirtualContext {
  private agentId: string;
  private budget: ContextBudgetManager;
  private compressor: ContextCompressor;
  private maintenance: ContextMaintenance;
  private searcher: ConversationSearch;
  private activeWindow: ContextMessage[] = [];
  private archived: ArchivedSegment[] = [];
  private allMessages: ContextMessage[] = [];
  private compressionThreshold: number;
  private activeWindowRatio: number;
  private lastMaintained: string | null = null;

  constructor(config: VirtualContextConfig) {
    this.agentId = config.agentId;
    this.activeWindowRatio = config.activeWindowRatio ?? 0.6;
    this.compressionThreshold = config.compressionThreshold ?? 0.75;

    const activeBudget = Math.floor(config.maxTokens * this.activeWindowRatio);

    this.budget = new ContextBudgetManager({
      agentId: config.agentId,
      maxTokens: activeBudget,
    });

    this.compressor = new ContextCompressor({ maxTokens: config.maxTokens });
    this.maintenance = new ContextMaintenance();
    this.searcher = new ConversationSearch();
  }

  push(message: ContextMessage): void {
    this.activeWindow.push(message);
    this.allMessages.push(message);
    this.budget.trackUsage(message.content.length);

    const ratio = this.activeWindow.reduce(
      (sum, m) => sum + m.content.length,
      0,
    ) / this.budget.getSnapshot().maxTokens;

    if (ratio >= this.compressionThreshold && this.activeWindow.length > 1) {
      this.archiveSegment(1);
    }
  }

  pushBatch(messages: ContextMessage[]): void {
    for (const msg of messages) {
      this.push(msg);
    }
  }

  getContext(): ContextMessage[] {
    return [...this.activeWindow];
  }

  search(query: string, options?: SearchOptions): ContextMessage[] {
    this.searcher.clear();
    this.searcher.indexSession(this.agentId, this.allMessages);
    const results = this.searcher.search(query, options);
    const seen = new Set<number>();
    const found: ContextMessage[] = [];
    for (const r of results) {
      const idx = r.messageIndex;
      if (!seen.has(idx) && idx >= 0 && idx < this.allMessages.length) {
        seen.add(idx);
        found.push(this.allMessages[idx]);
      }
    }
    return found;
  }

  swap(count: number): ContextMessage[] {
    if (count <= 0 || this.activeWindow.length === 0) return [];
    const actual = Math.min(count, this.activeWindow.length);
    const removed = this.activeWindow.splice(0, actual);
    const releasedTokens = removed.reduce((sum, m) => sum + m.content.length, 0);
    this.budget.reset(Math.max(0, this.budget.getSnapshot().usedTokens - releasedTokens));
    return removed;
  }

  archiveSegment(count: number): ArchivedSegment {
    const removed = this.swap(count);
    if (removed.length === 0) {
      return {
        id: `arch-${COUNTER()}`,
        summary: '',
        originalCount: 0,
        originalTokens: 0,
        compressedTokens: 0,
        timestamp: new Date().toISOString(),
        messages: [],
      };
    }

    const originalTokens = removed.reduce((sum, m) => sum + m.content.length, 0);
    const compressed = this.compressor.compress(removed.map(m => ({ role: m.role, content: m.content })));
    const summary = compressed.messages.map(m => `${m.role}: ${m.content}`).join('\n').slice(0, 500);

    const segment: ArchivedSegment = {
      id: `arch-${COUNTER()}`,
      summary,
      originalCount: removed.length,
      originalTokens,
      compressedTokens: compressed.compressedTokens,
      timestamp: new Date().toISOString(),
      messages: removed,
    };
    this.archived.push(segment);
    return segment;
  }

  maintain(): void {
    const all = [...this.activeWindow];
    const result = this.maintenance.maintain(all);
    const removedCount = all.length - result.length;
    if (removedCount > 0) {
      this.activeWindow = result;
    }
    const usedTokens = this.activeWindow.reduce((sum, m) => sum + m.content.length, 0);
    this.budget.reset(usedTokens);
    this.lastMaintained = new Date().toISOString();
  }

  getArchived(): ArchivedSegment[] {
    return [...this.archived];
  }

  getStats(): VirtualContextStats {
    const activeTokens = this.activeWindow.reduce((sum, m) => sum + m.content.length, 0);
    const archivedTokens = this.archived.reduce((sum, s) => sum + s.compressedTokens, 0);
    const archivedOriginal = this.archived.reduce((sum, s) => sum + s.originalTokens, 0);
    const compressionRatio = archivedOriginal > 0
      ? (archivedOriginal - archivedTokens) / archivedOriginal
      : 0;

    return {
      activeWindowSize: this.activeWindow.length,
      archivedCount: this.archived.length,
      totalTokens: activeTokens + archivedTokens,
      budgetLevel: this.budget.getLevel(),
      compressionRatio,
      lastMaintained: this.lastMaintained,
    };
  }
}
