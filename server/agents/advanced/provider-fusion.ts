import { z } from 'zod';
import type { AIProvider } from '../../ai/provider';

// ─── Types (Zod) ────────────────────────────────────────────────
export const FusionStrategySchema = z.enum([
  'weightedVote',
  'majority',
  'longest',
  'llmSynthesize',
]);
export type FusionStrategy = z.infer<typeof FusionStrategySchema>;

export const ALL_STRATEGIES: FusionStrategy[] = [
  'weightedVote',
  'majority',
  'longest',
  'llmSynthesize',
];

export const FusionProviderSpecSchema = z.object({
  name: z.string().min(1),
  model: z.string().optional(),
  weight: z.number().min(0).max(10).default(1),
});
export type FusionProviderSpec = z.input<typeof FusionProviderSpecSchema>;

export const FusionConfigSchema = z.object({
  enabled: z.boolean().default(false),
  strategy: FusionStrategySchema.default('weightedVote'),
  providers: z.array(FusionProviderSpecSchema).default([]),
  perProviderTimeoutMs: z.number().int().positive().max(120000).default(15000),
  // Fallback to longest when weightedVote ties or all confidence equal
  confidenceFloor: z.number().min(0).max(1).default(0),
  // When true, llmSynthesize uses the active provider to condense results
  synthesizeWithActiveProvider: z.boolean().default(true),
});
export type FusionConfig = z.infer<typeof FusionConfigSchema>;

export const FusionContributionSchema = z.object({
  provider: z.string(),
  model: z.string().nullable(),
  output: z.string(),
  confidence: z.number().min(0).max(1),
  weight: z.number().min(0),
  latencyMs: z.number().int().nonnegative(),
  status: z.enum(['ok', 'error', 'timeout']),
  error: z.string().nullable(),
});
export type FusionContribution = z.infer<typeof FusionContributionSchema>;

export const FusionResultSchema = z.object({
  answer: z.string(),
  strategy: FusionStrategySchema,
  contributions: z.array(FusionContributionSchema),
  weights: z.record(z.string(), z.number()),
  okCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
});
export type FusionResult = z.infer<typeof FusionResultSchema>;

export const FusionStatsSchema = z.object({
  totalFusions: z.number().int().nonnegative(),
  totalOk: z.number().int().nonnegative(),
  totalErrors: z.number().int().nonnegative(),
  totalContributions: z.number().int().nonnegative(),
  lastDurationMs: z.number().int().nonnegative(),
  lastStrategy: FusionStrategySchema.nullable(),
});
export type FusionStats = z.infer<typeof FusionStatsSchema>;

export const FusionHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalFusions: z.number().int().nonnegative(),
  lastErrorRate: z.number().min(0).max(1),
});
export type FusionHealth = z.infer<typeof FusionHealthSchema>;

// ─── Confidence scoring ─────────────────────────────────────────
// Transparent heuristic (NOT ML). Combines:
//  1. Optional self-reported confidence marker:  {"confidence": 0.x}  (JSON) or "confidence: 0.x"
//  2. Length normalization vs peer set (longer, substantive answers score higher up to a cap)
//  3. Provider weight multiplier
export function scoreConfidence(
  output: string,
  weight: number,
  peerLengths: number[],
): number {
  const trimmed = output.trim();
  if (!trimmed) return 0;

  // 1. Self-reported marker
  let marker = 0;
  const jsonMatch = trimmed.match(/\{[^{}]*"confidence"\s*:\s*([0-9](?:\.[0-9]+)?)\s*[^{}]*\}/i);
  if (jsonMatch) {
    const v = parseFloat(jsonMatch[1]);
    if (!Number.isNaN(v)) marker = Math.min(1, Math.max(0, v));
  } else {
    const inlineMatch = trimmed.match(/confidence\s*[:=]\s*([0-9](?:\.[0-9]+)?)/i);
    if (inlineMatch) {
      const v = parseFloat(inlineMatch[1]);
      if (!Number.isNaN(v)) marker = Math.min(1, Math.max(0, v));
    }
  }

  // 2. Length normalization (log-scaled, capped at 1 for >= peer median * 2)
  const len = trimmed.length;
  const maxLen = peerLengths.length ? Math.max(...peerLengths, 1) : 1;
  const lengthScore = Math.min(1, Math.log10(len + 1) / Math.log10(maxLen + 1));

  // Blend: self-report dominates when present, else length-based
  const base = marker > 0 ? marker * 0.8 + lengthScore * 0.2 : 0.3 + lengthScore * 0.7;
  const weighted = base * Math.min(1, Math.max(0.1, weight));
  return Math.min(1, Math.max(0, weighted));
}

// ─── Parallel dispatch with per-provider timeout + error isolation ─
async function dispatchOne(
  provider: AIProvider,
  spec: FusionProviderSpec,
  prompt: string,
  system: string | undefined,
  timeoutMs: number,
): Promise<FusionContribution> {
  const start = Date.now();
  const timeout = new Promise<{ status: 'timeout' }>((resolve) => {
    setTimeout(() => resolve({ status: 'timeout' }), timeoutMs);
  });

  const call = provider.generate(prompt, system, spec.model, undefined);

  try {
    const raced = await Promise.race([call, timeout]);
    if (raced && (raced as { status: 'timeout' }).status === 'timeout') {
      return makeContribution(provider, spec, '', 0, Date.now() - start, 'timeout', 'Provider timed out');
    }
    const resp = raced as Awaited<typeof call>;
    const output = (resp?.content ?? '').trim();
    return makeContribution(
      provider,
      spec,
      output,
      // confidence computed later with peer lengths
      0,
      Date.now() - start,
      output ? 'ok' : 'error',
      output ? null : 'Empty response',
    );
  } catch (err) {
    return makeContribution(
      provider,
      spec,
      '',
      0,
      Date.now() - start,
      'error',
      err instanceof Error ? err.message : String(err),
    );
  }
}

function makeContribution(
  provider: AIProvider,
  spec: FusionProviderSpec,
  output: string,
  confidence: number,
  latencyMs: number,
  status: FusionContribution['status'],
  error: string | null,
): FusionContribution {
  return {
    provider: provider.name,
    model: spec.model ?? null,
    output,
    confidence,
    weight: spec.weight,
    latencyMs,
    status,
    error,
  };
}

// ─── Merge strategies ───────────────────────────────────────────
function mergeResults(
  contributions: FusionContribution[],
  strategy: FusionStrategy,
  synthesize?: (prompt: string, parts: string[], system?: string) => Promise<string>,
  system?: string,
): Promise<string> {
  const ok = contributions.filter((c) => c.status === 'ok' && c.output);
  if (ok.length === 0) {
    return Promise.resolve(contributions[0]?.output ?? '');
  }

  switch (strategy) {
    case 'longest': {
      const longest = ok.reduce((a, b) => (b.output.length > a.output.length ? b : a));
      return Promise.resolve(longest.output);
    }
    case 'majority': {
      // Group by normalized first-line / leading phrase; pick the most common.
      const buckets = new Map<string, FusionContribution[]>();
      for (const c of ok) {
        const key = c.output.slice(0, 80).toLowerCase().replace(/\s+/g, ' ').trim();
        const arr = buckets.get(key) ?? [];
        arr.push(c);
        buckets.set(key, arr);
      }
      let best: FusionContribution[] = [];
      for (const arr of buckets.values()) {
        if (arr.length > best.length) best = arr;
      }
      if (best.length > 1) {
        return Promise.resolve(best[0].output);
      }
      // No majority → fall back to weighted choice
      return Promise.resolve(pickWeighted(ok).output);
    }
    case 'weightedVote': {
      return Promise.resolve(pickWeighted(ok).output);
    }
    case 'llmSynthesize': {
      if (synthesize) {
        return synthesize(
          'Synthesize the following provider responses into a single concise, accurate answer. Resolve contradictions by favoring the most confident and detailed response.',
          ok.map((c) => `[${c.provider}] ${c.output}`),
          system,
        ).catch(() => pickWeighted(ok).output);
      }
      return Promise.resolve(pickWeighted(ok).output);
    }
    default:
      return Promise.resolve(pickWeighted(ok).output);
  }
}

function pickWeighted(ok: FusionContribution[]): FusionContribution {
  const total = ok.reduce((s, c) => s + c.confidence * c.weight, 0);
  if (total <= 0) {
    return ok.reduce((a, b) => (b.output.length > a.output.length ? b : a));
  }
  // Deterministic tie-break: highest confidence*weight, then longest
  return [...ok]
    .sort((a, b) => b.confidence * b.weight - a.confidence * a.weight || b.output.length - a.output.length)
    [0];
}

// ─── Engine ─────────────────────────────────────────────────────
export class FusionEngine {
  private config: FusionConfig = FusionConfigSchema.parse({});
  private stats: FusionStats = {
    totalFusions: 0,
    totalOk: 0,
    totalErrors: 0,
    totalContributions: 0,
    lastDurationMs: 0,
    lastStrategy: null,
  };
  private providerResolver: ((name: string) => AIProvider | null) | null = null;
  private synthesizer:
    | ((prompt: string, parts: string[], system?: string) => Promise<string>)
    | null = null;

  constructor(opts?: {
    resolveProvider?: (name: string) => AIProvider | null;
    synthesize?: (prompt: string, parts: string[], system?: string) => Promise<string>;
  }) {
    this.providerResolver = opts?.resolveProvider ?? null;
    this.synthesizer = opts?.synthesize ?? null;
  }

  /** Re-wire the provider resolver / synthesizer at runtime (e.g. at server startup). */
  configure(opts: {
    resolveProvider?: (name: string) => AIProvider | null;
    synthesize?: (prompt: string, parts: string[], system?: string) => Promise<string>;
  }): void {
    if (opts.resolveProvider) this.providerResolver = opts.resolveProvider;
    if (opts.synthesize) this.synthesizer = opts.synthesize;
  }

  getConfig(): FusionConfig {
    return FusionConfigSchema.parse(this.config);
  }

  updateConfig(input: unknown): FusionConfig {
    const merged = { ...this.config, ...(input as Record<string, unknown>) };
    this.config = FusionConfigSchema.parse(merged);
    return this.getConfig();
  }

  getStats(): FusionStats {
    return { ...this.stats };
  }

  getHealth(): FusionHealth {
    const denom = this.stats.totalContributions || 1;
    const lastErrorRate = Math.min(1, this.stats.totalErrors / denom);
    const status: FusionHealth['status'] =
      this.stats.totalFusions === 0
        ? 'healthy'
        : lastErrorRate > 0.5
          ? 'critical'
          : lastErrorRate > 0
            ? 'degraded'
            : 'healthy';
    return { status, totalFusions: this.stats.totalFusions, lastErrorRate };
  }

  reset(): void {
    this.stats = {
      totalFusions: 0,
      totalOk: 0,
      totalErrors: 0,
      totalContributions: 0,
      lastDurationMs: 0,
      lastStrategy: null,
    };
  }

  exportState(): string {
    return JSON.stringify({ config: this.config, stats: this.stats });
  }

  importState(state: string): void {
    const parsed = JSON.parse(state) as { config?: unknown; stats?: unknown };
    this.config = FusionConfigSchema.parse(parsed.config ?? {});
    if (parsed.stats) {
      this.stats = FusionStatsSchema.parse(parsed.stats);
    }
  }

  async fuse(input: {
    prompt: string;
    system?: string;
    providers?: FusionProviderSpec[];
    strategy?: FusionStrategy;
    resolveProvider?: (name: string) => AIProvider | null;
  }): Promise<FusionResult> {
    const cfg = this.getConfig();
    const strategy = input.strategy ?? cfg.strategy;
    const specs = input.providers ?? cfg.providers;
    const resolve = input.resolveProvider ?? this.providerResolver;

    if (!specs || specs.length === 0) {
      throw new Error('At least one provider spec is required for fusion');
    }
    if (!resolve) {
      throw new Error('No provider resolver configured for fusion');
    }

    const start = Date.now();
    const peerLengths: number[] = [];

    const tasks = specs.map(async (rawSpec) => {
      const spec = FusionProviderSpecSchema.parse(rawSpec);
      const provider = resolve(spec.name);
      if (!provider) {
        return makeContribution(
          { name: spec.name, generate: async () => ({ content: '', model: '', usage: { input: 0, output: 0 } }) },
          spec,
          '',
          0,
          0,
          'error',
          `Provider "${spec.name}" not found`,
        );
      }
      return dispatchOne(provider, spec, input.prompt, input.system, cfg.perProviderTimeoutMs);
    });

    const raw = await Promise.all(tasks);
    for (const c of raw) peerLengths.push(c.output.length);

    // Compute confidence with peer lengths
    const contributions = raw.map((c) => ({
      ...c,
      confidence: c.status === 'ok' && c.output ? scoreConfidence(c.output, c.weight, peerLengths) : 0,
    }));

    const answer = await mergeResults(
      contributions,
      strategy,
      this.synthesizer ?? undefined,
      input.system,
    );

    const okCount = contributions.filter((c) => c.status === 'ok').length;
    const errorCount = contributions.length - okCount;
    const durationMs = Date.now() - start;

    this.stats.totalFusions += 1;
    this.stats.totalOk += okCount;
    this.stats.totalErrors += errorCount;
    this.stats.totalContributions += contributions.length;
    this.stats.lastDurationMs = durationMs;
    this.stats.lastStrategy = strategy;

    const weights: Record<string, number> = {};
    for (const c of contributions) weights[c.provider] = c.confidence * c.weight;

    return {
      answer,
      strategy,
      contributions,
      weights,
      okCount,
      errorCount,
      durationMs,
    };
  }
}

export const fusionEngine = new FusionEngine();
export default fusionEngine;

// Config-gated hook for the AI router (mirrors compressPromptIfEnabled)
export function isFusionEnabled(): boolean {
  return fusionEngine.getConfig().enabled;
}

export async function fuseIfEnabled(input: {
  prompt: string;
  system?: string;
  resolveProvider?: (name: string) => AIProvider | null;
}): Promise<FusionResult | null> {
  if (!isFusionEnabled()) return null;
  const cfg = fusionEngine.getConfig();
  if (cfg.providers.length === 0) return null;
  return fusionEngine.fuse({
    prompt: input.prompt,
    system: input.system,
    providers: cfg.providers,
    strategy: cfg.strategy,
    resolveProvider: input.resolveProvider,
  });
}

/** Like fuseIfEnabled but returns just the merged answer string (null when fusion is off / unavailable). */
export async function fuseAnswerIfEnabled(input: {
  prompt: string;
  system?: string;
  resolveProvider?: (name: string) => AIProvider | null;
}): Promise<string | null> {
  const result = await fuseIfEnabled(input);
  return result ? result.answer : null;
}
