import { randomUUID } from 'crypto';
import { z } from 'zod';

export const StepInputMappingSchema = z.record(z.string(), z.unknown());
export type StepInputMapping = z.infer<typeof StepInputMappingSchema>;

export const ToolStepSchema = z.object({
  toolName: z.string().min(1),
  description: z.string().optional(),
  inputMapping: StepInputMappingSchema.optional(),
  outputFilter: z.string().optional(),
  continueOnFailure: z.boolean().optional().default(false),
});
export type ToolStep = z.input<typeof ToolStepSchema>;
export type ToolStepStored = z.infer<typeof ToolStepSchema>;

export const _ComposedToolInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  steps: z.array(ToolStepSchema).min(1),
  inputSchema: z.record(z.string(), z.unknown()).optional(),
});
export type ComposedTool = z.input<typeof _ComposedToolInputSchema>;
export type ComposedToolStored = z.infer<typeof _ComposedToolInputSchema>;

export const ComposedToolSchema = _ComposedToolInputSchema;

export const ToolCompositionConfigSchema = z.object({
  maxStepsPerComposition: z.number().int().positive().default(20),
  maxCompositions: z.number().int().positive().default(100),
  maxResults: z.number().int().positive().default(500),
});
export type ToolCompositionConfig = z.infer<typeof ToolCompositionConfigSchema>;

export const CompositionStepResultSchema = z.object({
  stepIndex: z.number().int().nonnegative(),
  toolName: z.string().min(1),
  input: z.unknown(),
  output: z.unknown(),
  status: z.enum(['completed', 'failed', 'skipped']),
  durationMs: z.number().int().nonnegative(),
  error: z.string().optional(),
});
export type CompositionStepResult = z.infer<typeof CompositionStepResultSchema>;

export const CompositionResultSchema = z.object({
  id: z.string().min(1),
  compositionName: z.string().min(1),
  input: z.unknown(),
  steps: z.array(CompositionStepResultSchema),
  status: z.enum(['completed', 'failed']),
  totalDurationMs: z.number().int().nonnegative(),
  startedAt: z.string(),
  completedAt: z.string(),
});
export type CompositionResult = z.infer<typeof CompositionResultSchema>;

export const CompositionStatsSchema = z.object({
  totalCompositions: z.number().int().nonnegative(),
  totalExecutions: z.number().int().nonnegative(),
  completedExecutions: z.number().int().nonnegative(),
  failedExecutions: z.number().int().nonnegative(),
  avgDurationMs: z.number().nonnegative(),
  compositionNames: z.array(z.string()),
  executionsByComposition: z.record(z.string(), z.number().int().nonnegative()),
});
export type CompositionStats = z.infer<typeof CompositionStatsSchema>;

export const CompositionHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalCompositions: z.number().int().nonnegative(),
  totalExecutions: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
});
export type CompositionHealth = z.infer<typeof CompositionHealthSchema>;

export const DEFAULT_TOOL_COMPOSITION_CONFIG: ToolCompositionConfig = {
  maxStepsPerComposition: 20,
  maxCompositions: 100,
  maxResults: 500,
};

export type ToolExecutor = (toolName: string, args: Record<string, unknown>) => Promise<unknown>;

export class ToolComposition {
  private compositions = new Map<string, ComposedToolStored>();
  private results: CompositionResult[] = [];
  private config: ToolCompositionConfig;

  constructor(config?: Partial<ToolCompositionConfig>) {
    this.config = ToolCompositionConfigSchema.parse(config ?? {});
  }

  getConfig(): ToolCompositionConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<ToolCompositionConfig>): ToolCompositionConfig {
    this.config = ToolCompositionConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerComposition(tool: ComposedTool): ComposedToolStored {
    const parsed = ComposedToolSchema.parse(tool);
    if (this.compositions.size >= this.config.maxCompositions) {
      throw new Error(`Max compositions reached (${this.config.maxCompositions})`);
    }
    if (parsed.steps.length > this.config.maxStepsPerComposition) {
      throw new Error(`Composition "${parsed.name}" exceeds max steps (${this.config.maxStepsPerComposition})`);
    }
    this.compositions.set(parsed.name, parsed);
    return parsed;
  }

  unregisterComposition(name: string): boolean {
    return this.compositions.delete(name);
  }

  getComposition(name: string): ComposedTool | undefined {
    return this.compositions.get(name);
  }

  getAllCompositions(): ComposedTool[] {
    return Array.from(this.compositions.values());
  }

  hasComposition(name: string): boolean {
    return this.compositions.has(name);
  }

  private resolveInput(step: ToolStep, prevOutput: unknown, originalInput: unknown): Record<string, unknown> {
    if (!step.inputMapping) {
      return { input: prevOutput ?? originalInput };
    }

    const resolved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(step.inputMapping)) {
      if (typeof value === 'string') {
        if (value === '{{prev}}') {
          resolved[key] = prevOutput;
        } else if (value === '{{input}}') {
          resolved[key] = originalInput;
        } else if (value.startsWith('{{prev.') && value.endsWith('}}')) {
          const propPath = value.slice(7, -2).trim();
          if (prevOutput && typeof prevOutput === 'object') {
            resolved[key] = (prevOutput as Record<string, unknown>)[propPath];
          }
        } else if (value.startsWith('{{input.') && value.endsWith('}}')) {
          const propPath = value.slice(8, -2).trim();
          if (originalInput && typeof originalInput === 'object') {
            resolved[key] = (originalInput as Record<string, unknown>)[propPath];
          }
        } else {
          resolved[key] = value;
        }
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }

  private filterOutput(output: unknown, filter?: string): unknown {
    if (!filter || output === undefined || output === null) return output;
    if (typeof output === 'object' && output !== null) {
      return (output as Record<string, unknown>)[filter];
    }
    return output;
  }

  async execute(
    name: string,
    input: unknown,
    executor: ToolExecutor,
  ): Promise<CompositionResult> {
    const composition = this.compositions.get(name);
    if (!composition) throw new Error(`Composition "${name}" not found`);

    const startedAt = new Date().toISOString();
    const overallStart = Date.now();
    const stepResults: CompositionStepResult[] = [];
    let prevOutput: unknown = input;

    for (let i = 0; i < composition.steps.length; i++) {
      const step = composition.steps[i];
      const stepStart = Date.now();
      const stepInput = this.resolveInput(step, prevOutput, input);

      try {
        const output = await executor(step.toolName, stepInput);
        const filtered = this.filterOutput(output, step.outputFilter);
        const durationMs = Date.now() - stepStart;

        stepResults.push({
          stepIndex: i,
          toolName: step.toolName,
          input: stepInput,
          output: filtered,
          status: 'completed',
          durationMs,
        });

        prevOutput = filtered ?? output;
      } catch (e: any) {
        const durationMs = Date.now() - stepStart;

        if (step.continueOnFailure) {
          stepResults.push({
            stepIndex: i,
            toolName: step.toolName,
            input: stepInput,
            output: null,
            status: 'skipped',
            durationMs,
            error: e.message ?? String(e),
          });
          continue;
        }

        stepResults.push({
          stepIndex: i,
          toolName: step.toolName,
          input: stepInput,
          output: null,
          status: 'failed',
          durationMs,
          error: e.message ?? String(e),
        });

        const result: CompositionResult = {
          id: randomUUID(),
          compositionName: name,
          input,
          steps: stepResults,
          status: 'failed',
          totalDurationMs: Date.now() - overallStart,
          startedAt,
          completedAt: new Date().toISOString(),
        };
        this.results.push(result);
        this.pruneResults();
        return result;
      }
    }

    const result: CompositionResult = {
      id: randomUUID(),
      compositionName: name,
      input,
      steps: stepResults,
      status: 'completed',
      totalDurationMs: Date.now() - overallStart,
      startedAt,
      completedAt: new Date().toISOString(),
    };
    this.results.push(result);
    this.pruneResults();
    return result;
  }

  getResult(id: string): CompositionResult | undefined {
    return this.results.find(r => r.id === id);
  }

  getAllResults(): CompositionResult[] {
    return [...this.results];
  }

  getResultsByComposition(name: string): CompositionResult[] {
    return this.results.filter(r => r.compositionName === name);
  }

  clearResults(): void {
    this.results = [];
  }

  private pruneResults(): void {
    if (this.results.length > this.config.maxResults) {
      this.results = this.results.slice(this.results.length - this.config.maxResults);
    }
  }

  getStats(): CompositionStats {
    const totalExecutions = this.results.length;
    const completedExecutions = this.results.filter(r => r.status === 'completed').length;
    const failedExecutions = this.results.filter(r => r.status === 'failed').length;
    const totalDuration = this.results.reduce((sum, r) => sum + r.totalDurationMs, 0);
    const avgDurationMs = totalExecutions > 0 ? totalDuration / totalExecutions : 0;
    const executionsByComposition: Record<string, number> = {};
    for (const r of this.results) {
      executionsByComposition[r.compositionName] = (executionsByComposition[r.compositionName] ?? 0) + 1;
    }

    return {
      totalCompositions: this.compositions.size,
      totalExecutions,
      completedExecutions,
      failedExecutions,
      avgDurationMs,
      compositionNames: Array.from(this.compositions.keys()),
      executionsByComposition,
    };
  }

  getHealth(): CompositionHealth {
    const stats = this.getStats();
    const totalFinished = stats.completedExecutions + stats.failedExecutions;
    const successRate = totalFinished > 0 ? stats.completedExecutions / totalFinished : 1;

    const status: CompositionHealth['status'] =
      stats.totalCompositions === 0 ? 'healthy' :
      successRate === 0 ? 'critical' :
      successRate < 0.5 ? 'degraded' : 'healthy';

    return { status, totalCompositions: stats.totalCompositions, totalExecutions: stats.totalExecutions, successRate };
  }

  exportData(): {
    compositions: ComposedToolStored[];
    results: CompositionResult[];
    config: ToolCompositionConfig;
  } {
    return {
      compositions: Array.from(this.compositions.values()).map(c => ({ ...c, steps: c.steps.map(s => ({ ...s })) })),
      results: this.results.map(r => ({ ...r, steps: r.steps.map(s => ({ ...s })) })),
      config: { ...this.config },
    };
  }

  importData(data: { compositions: ComposedTool[]; results: CompositionResult[]; config: ToolCompositionConfig }): { compositions: number; results: number } {
    let compositions = 0;
    for (const c of data.compositions) {
      if (this.compositions.has(c.name)) continue;
      this.compositions.set(c.name, ComposedToolSchema.parse(c));
      compositions++;
    }
    let results = 0;
    for (const r of data.results) {
      if (this.results.some(existing => existing.id === r.id)) continue;
      this.results.push(CompositionResultSchema.parse(r));
      results++;
    }
    this.pruneResults();
    return { compositions, results };
  }
}

export const toolComposition = new ToolComposition();

toolComposition.registerComposition({
  name: 'research_and_report',
  description: 'Search the web, read results, summarize, and produce a final report',
  steps: [
    { toolName: 'web_search', description: 'Search for relevant information', inputMapping: { query: '{{input}}' } },
    { toolName: 'read_results', description: 'Read the top search results', inputMapping: { searchResults: '{{prev}}' } },
    { toolName: 'summarize', description: 'Summarize all findings', inputMapping: { content: '{{prev}}' } },
    { toolName: 'write_report', description: 'Produce final report', inputMapping: { summary: '{{prev}}' } },
  ],
  inputSchema: { type: 'string', description: 'The topic or query to research' },
});
