import { PromptLayer } from './types';

interface VarContext {
  agent?: { id: string; name: string; role: string; department: string; tier: number; model: string; autonomy: string; };
  user?: { id: string; name: string; email?: string; tier?: string; };
  conversation?: { id: string; messageCount?: number; };
  current?: { date: string; time: string; dayOfWeek: string; };
  env?: Record<string, string>;
  action?: { type: string; payload?: Record<string, unknown>; };
  [key: string]: unknown;
}

const VAR_PATTERN = /@([a-zA-Z_][a-zA-Z0-9_.]*)/g;

export class PromptResolver {
  private tokenEstimator: (text: string) => number;

  constructor(tokenEstimator?: (text: string) => number) {
    this.tokenEstimator = tokenEstimator || this.defaultTokenEstimate;
  }

  private defaultTokenEstimate(text: string): number {
    return Math.ceil(text.length / 2.5);
  }

  estimateTokens(text: string): number {
    return this.tokenEstimator(text);
  }

  resolveVars(template: string, context: VarContext): { resolved: string; unresolved: string[] } {
    const unresolved: string[] = [];
    const resolved = template.replace(VAR_PATTERN, (match, path: string) => {
      const value = this.resolvePath(path, context);
      if (value === undefined || value === null) {
        unresolved.push(path);
        return `[${match} — unresolved]`;
      }
      return String(value);
    });
    return { resolved, unresolved };
  }

  private resolvePath(path: string, context: VarContext): unknown {
    const parts = path.split('.');
    let current: unknown = context;
    for (const part of parts) {
      if (current === null || current === undefined) return undefined;
      if (typeof current === 'object') {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
    return current;
  }

  computeBudget(
    baseTokens: number,
    deptTokens: number,
    actionTokens: number,
    safetyTokens: number,
    exampleTokens: number,
    maxTokens: number,
    hardCeiling: number,
    truncationPriority: PromptLayer[],
  ): {
    totalTokens: number;
    overHardCeiling: boolean;
    overMax: boolean;
    truncatedLayers: PromptLayer[];
    layerTokens: Record<PromptLayer, number>;
  } {
    const raw: Record<PromptLayer, number> = {
      base: baseTokens,
      dept: deptTokens,
      action: actionTokens,
      safety: safetyTokens,
      example: exampleTokens,
    };

    let total = Object.values(raw).reduce((a, b) => a + b, 0);
    const overHardCeiling = total > hardCeiling;
    const truncatedLayers: PromptLayer[] = [];

    if (overHardCeiling) {
      let remaining = total;
      for (const layer of truncationPriority) {
        if (remaining <= hardCeiling) break;
        if (raw[layer] > 0) {
          remaining -= raw[layer];
          truncatedLayers.push(layer);
          raw[layer] = 0;
        }
      }
      total = remaining;
    }

    const overMax = total > maxTokens;

    return {
      totalTokens: total,
      overHardCeiling,
      overMax,
      truncatedLayers,
      layerTokens: raw,
    };
  }

  buildDefaultContext(): VarContext {
    const now = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return {
      current: {
        date: now.toISOString().split('T')[0],
        time: now.toTimeString().split(' ')[0],
        dayOfWeek: days[now.getDay()],
      },
      env: {},
    };
  }
}

export const promptResolver = new PromptResolver();
