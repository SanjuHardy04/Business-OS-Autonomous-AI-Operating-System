export type BudgetLevel = 'normal' | 'warning' | 'compression' | 'critical';

export interface ContextBudgetConfig {
  agentId: string;
  maxTokens: number;
  warningThreshold?: number;
  compressionThreshold?: number;
  stopThreshold?: number;
}

export interface BudgetSnapshot {
  agentId: string;
  maxTokens: number;
  usedTokens: number;
  availableTokens: number;
  usageRatio: number;
  level: BudgetLevel;
}

function clampThreshold(value: number, label: string): number {
  if (value < 0 || value > 1) {
    throw new RangeError(`${label} must be between 0 and 1, got ${value}`);
  }
  return value;
}

export class ContextBudgetManager {
  private agentId: string;
  private maxTokens: number;
  private usedTokens: number;
  private warningThreshold: number;
  private compressionThreshold: number;
  private stopThreshold: number;

  constructor(config: ContextBudgetConfig) {
    this.agentId = config.agentId;
    this.maxTokens = Math.max(0, config.maxTokens);
    this.usedTokens = 0;

    let warn = config.warningThreshold ?? 0.7;
    let comp = config.compressionThreshold ?? 0.8;
    let stop = config.stopThreshold ?? 0.95;

    warn = clampThreshold(warn, 'warningThreshold');
    comp = clampThreshold(comp, 'compressionThreshold');
    stop = clampThreshold(stop, 'stopThreshold');

    if (warn > comp) {
      const tmp = warn;
      warn = comp;
      comp = tmp;
    }
    if (comp > stop) {
      const tmp = comp;
      comp = stop;
      stop = tmp;
    }

    this.warningThreshold = warn;
    this.compressionThreshold = comp;
    this.stopThreshold = stop;
  }

  private computeLevel(ratio: number): BudgetLevel {
    if (this.maxTokens === 0) return 'critical';
    if (ratio >= this.stopThreshold) return 'critical';
    if (ratio >= this.compressionThreshold) return 'compression';
    if (ratio >= this.warningThreshold) return 'warning';
    return 'normal';
  }

  trackUsage(tokens: number): BudgetSnapshot {
    if (typeof tokens !== 'number' || !Number.isFinite(tokens)) {
      throw new RangeError(`tokens must be a finite number, got ${tokens}`);
    }
    if (tokens < 0) {
      throw new RangeError(`tokens must be non-negative, got ${tokens}`);
    }
    this.usedTokens += tokens;
    return this.getSnapshot();
  }

  getSnapshot(): BudgetSnapshot {
    const ratio = this.maxTokens > 0 ? this.usedTokens / this.maxTokens : 1;
    const level = this.computeLevel(ratio);
    return {
      agentId: this.agentId,
      maxTokens: this.maxTokens,
      usedTokens: this.usedTokens,
      availableTokens: Math.max(0, this.maxTokens - this.usedTokens),
      usageRatio: Math.min(ratio, 1),
      level,
    };
  }

  reset(usedTokens?: number): void {
    if (usedTokens !== undefined) {
      if (typeof usedTokens !== 'number' || !Number.isFinite(usedTokens)) {
        throw new RangeError(`usedTokens must be a finite number, got ${usedTokens}`);
      }
      if (usedTokens < 0) {
        throw new RangeError(`usedTokens must be non-negative, got ${usedTokens}`);
      }
      this.usedTokens = usedTokens;
    } else {
      this.usedTokens = 0;
    }
  }

  getLevel(): BudgetLevel {
    return this.getSnapshot().level;
  }

  shouldWarn(): boolean {
    return this.getLevel() !== 'normal';
  }

  shouldCompress(): boolean {
    const level = this.getLevel();
    return level === 'compression' || level === 'critical';
  }

  shouldStop(): boolean {
    return this.getLevel() === 'critical';
  }
}
