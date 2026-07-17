import type { LogEntry, LogLevel } from './logger';

type AggWindow = '5m' | '1h' | '24h' | '7d' | 'all';

interface AggregationQuery {
  window?: AggWindow;
  module?: string;
  level?: string;
}

interface WindowCounters {
  entries: number;
  errors: number;
  byLevel: Record<string, number>;
  byModule: Record<string, { count: number; errors: number }>;
}

interface AggregationResult {
  totalEntries: number;
  totalErrors: number;
  errorRate: number;
  window: AggWindow;
  levelStats?: Record<string, number>;
  moduleStats?: { count: number; errors: number; errorRate: number } | null;
  topErrorModules: { module: string; errors: number }[];
}

interface AggregationSummary {
  totalEntries: number;
  totalErrors: number;
  errorRate: number;
  levels: Record<string, number>;
  modules: Record<string, { count: number; errorCount: number; errorRate: number }>;
  topErrorModules: { module: string; errors: number }[];
}

const WINDOW_MS: Record<AggWindow, number> = {
  '5m': 5 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  'all': Infinity,
};

const windowOrder: AggWindow[] = ['5m', '1h', '24h', '7d', 'all'];

export class LogAggregator {
  private entries: LogEntry[] = [];
  private maxEntries = 100_000;

  recordEntry(entry: LogEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries);
    }
  }

  getAggregation(query?: AggregationQuery): AggregationResult {
    const window = query?.window || 'all';
    const moduleFilter = query?.module;
    const levelFilter = query?.level;

    const now = Date.now();
    const windowMs = WINDOW_MS[window];
    const filtered = this.entries.filter(e => {
      if (windowMs < Infinity) {
        const entryTime = new Date(e.t).getTime();
        if (now - entryTime > windowMs) return false;
      }
      if (moduleFilter && e.m !== moduleFilter) return false;
      if (levelFilter && e.l !== levelFilter) return false;
      return true;
    });

    const totalEntries = filtered.length;
    const totalErrors = filtered.filter(e => e.l === 'error').length;
    const errorRate = totalEntries > 0 ? totalErrors / totalEntries : 0;

    const byLevel: Record<string, number> = { debug: 0, info: 0, warn: 0, error: 0 };
    const byModule: Record<string, { count: number; errors: number }> = {};
    for (const e of filtered) {
      byLevel[e.l] = (byLevel[e.l] || 0) + 1;
      if (!byModule[e.m]) byModule[e.m] = { count: 0, errors: 0 };
      byModule[e.m].count++;
      if (e.l === 'error') byModule[e.m].errors++;
    }

    const topErrorModules = Object.entries(byModule)
      .filter(([_, s]) => s.errors > 0)
      .sort(([, a], [, b]) => b.errors - a.errors)
      .slice(0, 10)
      .map(([module, stats]) => ({ module, errors: stats.errors }));

    const result: AggregationResult = {
      totalEntries,
      totalErrors,
      errorRate,
      window,
      topErrorModules,
    };

    if (moduleFilter && byModule[moduleFilter]) {
      const s = byModule[moduleFilter];
      result.moduleStats = { count: s.count, errors: s.errors, errorRate: s.count > 0 ? s.errors / s.count : 0 };
    } else if (moduleFilter) {
      result.moduleStats = null;
    }

    if (levelFilter) {
      result.levelStats = byLevel;
    }

    return result;
  }

  getAggregationStats(): AggregationSummary {
    const all = this.getAggregation({ window: 'all' });

    const levels: Record<string, number> = { debug: 0, info: 0, warn: 0, error: 0 };
    const modulesMap: Record<string, { count: number; errorCount: number; errorRate: number }> = {};

    for (const e of this.entries) {
      levels[e.l] = (levels[e.l] || 0) + 1;
      if (!modulesMap[e.m]) modulesMap[e.m] = { count: 0, errorCount: 0, errorRate: 0 };
      modulesMap[e.m].count++;
      if (e.l === 'error') modulesMap[e.m].errorCount++;
    }
    for (const m of Object.keys(modulesMap)) {
      modulesMap[m].errorRate = modulesMap[m].count > 0 ? modulesMap[m].errorCount / modulesMap[m].count : 0;
    }

    return {
      totalEntries: all.totalEntries,
      totalErrors: all.totalErrors,
      errorRate: all.errorRate,
      levels,
      modules: modulesMap,
      topErrorModules: all.topErrorModules,
    };
  }

  reset(): void {
    this.entries = [];
  }
}
