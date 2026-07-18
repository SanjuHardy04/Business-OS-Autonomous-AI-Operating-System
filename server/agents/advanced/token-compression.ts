import { z } from 'zod';

// ─── Types (Zod) ────────────────────────────────────────────────
export const CompressionStrategySchema = z.enum([
  'normalizeWhitespace',
  'dedupeRepeatedBlocks',
  'trimVerboseLists',
  'redundantPhraseFold',
]);
export type CompressionStrategy = z.infer<typeof CompressionStrategySchema>;

export const ALL_STRATEGIES: CompressionStrategy[] = [
  'normalizeWhitespace',
  'dedupeRepeatedBlocks',
  'trimVerboseLists',
  'redundantPhraseFold',
];

export const CompressionConfigSchema = z.object({
  enabled: z.boolean().default(true),
  strategies: z.array(CompressionStrategySchema).default([...ALL_STRATEGIES]),
  verboseListCap: z.number().int().positive().default(8),
  // Guard: if compression would reduce tokens by MORE than maxCompression,
  // it is likely destroying meaning — skip the most aggressive strategy.
  maxCompression: z.number().min(0).max(0.95).default(0.6),
});
export type CompressionConfig = z.infer<typeof CompressionConfigSchema>;

export const StrategySavingSchema = z.object({
  strategy: CompressionStrategySchema,
  tokensSaved: z.number().int().nonnegative(),
});
export type StrategySaving = z.infer<typeof StrategySavingSchema>;

export const CompressionResultSchema = z.object({
  original: z.string(),
  compressed: z.string(),
  originalTokens: z.number().int().nonnegative(),
  compressedTokens: z.number().int().nonnegative(),
  tokensSaved: z.number().int().nonnegative(),
  ratio: z.number().min(0).max(1),
  appliedStrategies: z.array(StrategySavingSchema),
  changed: z.boolean(),
});
export type CompressionResult = z.infer<typeof CompressionResultSchema>;

export const CompressionStatsSchema = z.object({
  totalCompressions: z.number().int().nonnegative(),
  totalOriginalTokens: z.number().int().nonnegative(),
  totalCompressedTokens: z.number().int().nonnegative(),
  totalTokensSaved: z.number().int().nonnegative(),
  avgRatio: z.number().min(0).max(1),
  lastRatio: z.number().min(0).max(1),
});
export type CompressionStats = z.infer<typeof CompressionStatsSchema>;

export const CompressionHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  avgRatio: z.number().min(0).max(1),
  totalCompressions: z.number().int().nonnegative(),
});
export type CompressionHealth = z.infer<typeof CompressionHealthSchema>;

const DEFAULT_CONFIG: CompressionConfig = {
  enabled: true,
  strategies: [...ALL_STRATEGIES],
  verboseListCap: 8,
  maxCompression: 0.6,
};

// Deterministic token estimator: ~4 chars per token (conservative, no I/O).
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

const REDUNDANT_PHRASES: Array<[RegExp, string]> = [
  [/\bplease note that\b/gi, ''],
  [/\bit should be noted that\b/gi, ''],
  [/\bas a matter of fact\b/gi, ''],
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bin the event that\b/gi, 'if'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\butilize\b/gi, 'use'],
];

// ─── Pure strategy functions ────────────────────────────────────
function normalizeWhitespace(text: string): string {
  // Collapse spaces/tabs but PRESERVE newlines — line structure is needed
  // by dedupeRepeatedBlocks and trimVerboseLists (which are line-based).
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .trim();
}

function dedupeRepeatedBlocks(text: string): string {
  const lines = text.split('\n');
  if (lines.length < 3) return text;
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const current = lines[i];
    let run = 1;
    while (i + run < lines.length && lines[i + run] === current && current.trim() !== '') {
      run++;
    }
    if (run >= 3) {
      out.push(`${current} [x${run}]`);
      i += run;
    } else {
      out.push(current);
      i += 1;
    }
  }
  return out.join('\n');
}

function trimVerboseLists(text: string, cap: number): string {
  const lines = text.split('\n');
  const listRe = /^\s*([-*•]|\d+[.)])\s+/;
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (listRe.test(lines[i])) {
      let run = 0;
      let j = i;
      while (j < lines.length && listRe.test(lines[j])) {
        run++;
        j++;
      }
      if (run > cap) {
        for (let k = 0; k < cap; k++) out.push(lines[i + k]);
        out.push(`[+${run - cap} more items]`);
        i = j;
        continue;
      }
    }
    out.push(lines[i]);
    i++;
  }
  return out.join('\n');
}

function redundantPhraseFold(text: string): string {
  let result = text;
  for (const [re, replacement] of REDUNDANT_PHRASES) {
    result = result.replace(re, replacement);
  }
  // Collapse any double spaces left behind.
  return result.replace(/\s{2,}/g, ' ').trim();
}

// ─── Engine ─────────────────────────────────────────────────────
export class TokenCompressor {
  private config: CompressionConfig;
  private stats: CompressionStats = {
    totalCompressions: 0,
    totalOriginalTokens: 0,
    totalCompressedTokens: 0,
    totalTokensSaved: 0,
    avgRatio: 1,
    lastRatio: 1,
  };

  constructor(config?: Partial<CompressionConfig>) {
    this.config = CompressionConfigSchema.parse(config ?? {});
  }

  getConfig(): CompressionConfig {
    return { ...this.config };
  }

  updateConfig(config: Partial<CompressionConfig>): CompressionConfig {
    this.config = CompressionConfigSchema.parse({ ...this.config, ...config });
    return this.getConfig();
  }

  private runStrategy(
    name: CompressionStrategy,
    text: string,
    beforeTokens: number,
  ): { text: string; saving: StrategySaving } {
    let next = text;
    switch (name) {
      case 'normalizeWhitespace':
        next = normalizeWhitespace(text);
        break;
      case 'dedupeRepeatedBlocks':
        next = dedupeRepeatedBlocks(text);
        break;
      case 'trimVerboseLists':
        next = trimVerboseLists(text, this.config.verboseListCap);
        break;
      case 'redundantPhraseFold':
        next = redundantPhraseFold(text);
        break;
    }
    const after = estimateTokens(next);
    return {
      text: next,
      saving: { strategy: name, tokensSaved: Math.max(0, beforeTokens - after) },
    };
  }

  compress(input: string): CompressionResult {
    const original = input ?? '';
    const originalTokens = estimateTokens(original);

    if (!this.config.enabled || originalTokens === 0) {
      return {
        original,
        compressed: original,
        originalTokens,
        compressedTokens: originalTokens,
        tokensSaved: 0,
        ratio: 1,
        appliedStrategies: [],
        changed: false,
      };
    }

    let text = original;
    const appliedStrategies: StrategySaving[] = [];
    for (const strategy of this.config.strategies) {
      const before = estimateTokens(text);
      const { text: next, saving } = this.runStrategy(strategy, text, before);
      text = next;
      if (saving.tokensSaved > 0) appliedStrategies.push(saving);
    }

    const compressedTokens = estimateTokens(text);
    const tokensSaved = Math.max(0, originalTokens - compressedTokens);
    let ratio = originalTokens === 0 ? 1 : compressedTokens / originalTokens;

    // Guard: only protect SHORT prompts from proportional noise. Large
    // genuinely redundant prompts should compress heavily, never revert them.
    const compression = 1 - ratio;
    if (compression > this.config.maxCompression && originalTokens < 50) {
      return {
        original,
        compressed: original,
        originalTokens,
        compressedTokens: originalTokens,
        tokensSaved: 0,
        ratio: 1,
        appliedStrategies: [],
        changed: false,
      };
    }

    this.record(originalTokens, compressedTokens);
    return {
      original,
      compressed: text,
      originalTokens,
      compressedTokens,
      tokensSaved,
      ratio,
      appliedStrategies,
      changed: text !== original,
    };
  }

  // Per-strategy breakdown without the global guard — for transparency.
  analyze(input: string): CompressionResult & { perStrategy: StrategySaving[] } {
    const original = input ?? '';
    const originalTokens = estimateTokens(original);
    const perStrategy: StrategySaving[] = [];
    let text = original;
    for (const strategy of this.config.strategies) {
      const before = estimateTokens(text);
      const { text: next, saving } = this.runStrategy(strategy, text, before);
      text = next;
      perStrategy.push(saving);
    }
    const compressedTokens = estimateTokens(text);
    return {
      original,
      compressed: text,
      originalTokens,
      compressedTokens,
      tokensSaved: Math.max(0, originalTokens - compressedTokens),
      ratio: originalTokens === 0 ? 1 : compressedTokens / originalTokens,
      appliedStrategies: perStrategy.filter((s) => s.tokensSaved > 0),
      changed: text !== original,
      perStrategy,
    };
  }

  private record(originalTokens: number, compressedTokens: number): void {
    this.stats.totalCompressions += 1;
    this.stats.totalOriginalTokens += originalTokens;
    this.stats.totalCompressedTokens += compressedTokens;
    this.stats.totalTokensSaved += Math.max(0, originalTokens - compressedTokens);
    this.stats.lastRatio = originalTokens === 0 ? 1 : compressedTokens / originalTokens;
    this.stats.avgRatio =
      this.stats.totalOriginalTokens === 0
        ? 1
        : this.stats.totalCompressedTokens / this.stats.totalOriginalTokens;
  }

  getStats(): CompressionStats {
    return { ...this.stats };
  }

  getHealth(): CompressionHealth {
    const avg = this.stats.avgRatio;
    const status = avg <= 0.8 ? 'healthy' : avg <= 0.95 ? 'degraded' : 'critical';
    return { status, avgRatio: avg, totalCompressions: this.stats.totalCompressions };
  }

  exportState(): string {
    return JSON.stringify({ config: this.config, stats: this.stats });
  }

  importState(json: string): void {
    const parsed = JSON.parse(json) as { config?: Partial<CompressionConfig>; stats?: CompressionStats };
    if (parsed.config) this.config = CompressionConfigSchema.parse(parsed.config);
    if (parsed.stats) this.stats = { ...this.stats, ...parsed.stats };
  }

  reset(): void {
    this.stats = {
      totalCompressions: 0,
      totalOriginalTokens: 0,
      totalCompressedTokens: 0,
      totalTokensSaved: 0,
      avgRatio: 1,
      lastRatio: 1,
    };
  }
}

export const tokenCompressor = new TokenCompressor();

// ─── Router integration (config-gated, opt-in, default OFF) ──────
// The AI router calls compressPromptIfEnabled() before sending a prompt to
// the provider. Disabled by default so production behavior is unchanged
// until an operator enables it via setCompressionEnabled(true).
let compressionEnabled = false;

export function setCompressionEnabled(value: boolean): void {
  compressionEnabled = value;
}

export function isCompressionEnabled(): boolean {
  return compressionEnabled;
}

export function compressPromptIfEnabled(text: string): string {
  if (!compressionEnabled) return text;
  return tokenCompressor.compress(text).compressed;
}
