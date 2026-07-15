import { generate } from '../ai/router';
import type { ToolRegistry } from '../agents/tool-registry';
import type { ToolResult } from '../agents/types';
import type { StreamEvent, ToolCallEvent, ToolResultEvent, ErrorEvent, DoneEvent, RunStopReason } from '../agents/stream-types';
import type { ToolPlanContext } from './descriptor-types';
import { buildPromptFromRegistry } from './descriptor';

export interface ReActStep {
  iteration: number;
  prompt: string;
  systemPrompt: string;
  llmResponse: string;
  parsedToolCalls: Array<{ name: string; args: Record<string, unknown>; raw: string }>;
  toolResults: ToolResult[];
  textOutput: string;
  durationMs: number;
}

export interface ReActConfig {
  agentId: string;
  task: string;
  systemPrompt?: string;
  model?: string;
  maxIterations?: number;
  maxToolErrors?: number;
  planContext?: ToolPlanContext;
  onEvent?: (event: StreamEvent) => void | Promise<void>;
}

export interface ReActResult {
  agentId: string;
  runId: string;
  task: string;
  finalContent: string;
  iterations: number;
  toolCalls: number;
  toolErrors: number;
  duration: number;
  stoppedReason: RunStopReason;
  steps: ReActStep[];
  events: StreamEvent[];
}

const DEFAULT_MAX_ITERATIONS = 25;
const DEFAULT_MAX_TOOL_ERRORS = 5;
const TOOL_CALL_PATTERN = /```tool_call\n([\s\S]*?)```/g;
const TOOL_RESULT_PATTERN = /```tool_result\n([\s\S]*?)```/g;

function parseToolCalls(content: string): Array<{ name: string; args: Record<string, unknown>; raw: string }> {
  const calls: Array<{ name: string; args: Record<string, unknown>; raw: string }> = [];
  const unique = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = TOOL_CALL_PATTERN.exec(content)) !== null) {
    const raw = match[1].trim();
    const dedupKey = `tool:${raw}`;
    if (unique.has(dedupKey)) continue;
    unique.add(dedupKey);
    try {
      const parsed = JSON.parse(raw);
      const name = String(parsed.name || parsed.tool || '');
      const args = (typeof parsed.arguments === 'object' && parsed.arguments !== null)
        ? parsed.arguments as Record<string, unknown>
        : typeof parsed.args === 'object' && parsed.args !== null
          ? parsed.args as Record<string, unknown>
          : {};
      if (name) {
        calls.push({ name, args, raw });
      }
    } catch {
      continue;
    }
  }

  return calls;
}

function extractTextWithoutToolBlocks(content: string): string {
  return content
    .replace(TOOL_CALL_PATTERN, '')
    .replace(TOOL_RESULT_PATTERN, '')
    .trim();
}

function buildToolResultsContext(results: ToolResult[]): string {
  if (results.length === 0) return '';
  return [
    '',
    '## Tool Execution Results',
    ...results.map(r => {
      const resultStr = typeof r.result === 'string' ? r.result : JSON.stringify(r.result, null, 2);
      if (r.error) {
        return `Tool "${r.name}" (call: ${r.toolCallId}) FAILED:\n\`\`\`tool_result\n{"name":"${r.name}","error":${JSON.stringify(r.error)}}\n\`\`\``;
      }
      return `Tool "${r.name}" (call: ${r.toolCallId}) returned:\n\`\`\`tool_result\n{"name":"${r.name}","result":${resultStr}}\n\`\`\``;
    }),
    'Use these results to continue. You may call more tools or provide a final answer.',
  ].join('\n');
}

function makeToolCallId(): string {
  return `tc_${crypto.randomUUID().slice(0, 8)}`;
}

function now(): string {
  return new Date().toISOString();
}

export class ToolUseProtocol {
  constructor(private registry: ToolRegistry) {}

  async execute(config: ReActConfig): Promise<ReActResult> {
    const runId = `react_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const {
      agentId,
      task,
      systemPrompt = '',
      model,
      maxIterations = DEFAULT_MAX_ITERATIONS,
      maxToolErrors = DEFAULT_MAX_TOOL_ERRORS,
      planContext,
      onEvent,
    } = config;

    const events: StreamEvent[] = [];
    const emit = onEvent ?? ((_: StreamEvent) => {});
    const startTime = Date.now();
    const steps: ReActStep[] = [];
    const collectedTextParts: string[] = [];

    let iterations = 0;
    let totalToolCalls = 0;
    let toolErrors = 0;
    let stoppedReason: RunStopReason = 'completed';
    let finalContent = '';
    let previousResults: ToolResult[] = [];

    if (!task || !task.trim()) {
      const doneEvent: DoneEvent = {
        type: 'done', agentId, runId, timestamp: now(), iteration: 0,
        reason: 'completed', finalContent: '', totalIterations: 0,
        totalToolCalls: 0, totalDurationMs: Date.now() - startTime,
      };
      events.push(doneEvent);
      await emit(doneEvent);
      return this.buildResult(agentId, runId, task, '', 0, 0, 0, Date.now() - startTime, 'completed', events, steps);
    }

    while (iterations < maxIterations) {
      iterations++;
      const stepStart = Date.now();

      const prompt = this.buildPrompt(task, previousResults);
      const tools = this.registry.list();
      const toolPrompt = planContext
        ? buildPromptFromRegistry(tools, planContext)
        : this.registry.buildToolSystemPrompt();
      const effectiveSystemPrompt = [
        systemPrompt,
        toolPrompt,
      ].filter(Boolean).join('\n');

      let aiResponse;
      try {
        aiResponse = await generate(prompt, effectiveSystemPrompt || undefined, model, undefined, {
          agentId,
          taskType: 'reasoning' as any,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        const errorEvent: ErrorEvent = {
          type: 'error', agentId, runId, timestamp: now(), iteration: iterations,
          code: 'PROVIDER_ERROR', message: errMsg, fatal: true,
        };
        events.push(errorEvent);
        await emit(errorEvent);
        stoppedReason = 'error';
        finalContent = collectedTextParts.join('\n');
        break;
      }

      const content = aiResponse?.content ?? '';
      if (!content) {
        stoppedReason = 'error';
        finalContent = collectedTextParts.join('\n');
        const errorEvent: ErrorEvent = {
          type: 'error', agentId, runId, timestamp: now(), iteration: iterations,
          code: 'EMPTY_RESPONSE', message: 'AI provider returned empty response', fatal: false,
        };
        events.push(errorEvent);
        await emit(errorEvent);
        break;
      }

      const textPart = extractTextWithoutToolBlocks(content);
      if (textPart) {
        collectedTextParts.push(textPart);
      }

      const parsedCalls = parseToolCalls(content);

      const stepToolResults: ToolResult[] = [];
      const stepParsedCalls: Array<{ name: string; args: Record<string, unknown>; raw: string }> = [];
      const textOutput = textPart;

      if (parsedCalls.length > 0) {
        for (const call of parsedCalls) {
          if (toolErrors >= maxToolErrors) break;

          stepParsedCalls.push(call);
          const toolCallId = makeToolCallId();
          totalToolCalls++;

          const tce: ToolCallEvent = {
            type: 'tool_call', agentId, runId, timestamp: now(), iteration: iterations,
            name: call.name, args: call.args, toolCallId,
          };
          events.push(tce);
          await emit(tce);

          const result = await this.registry.execute(call.name, call.args, { agentId });
          stepToolResults.push(result);

          const tre: ToolResultEvent = {
            type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
            name: result.name, toolCallId: result.toolCallId, result: result.result,
            error: result.error, durationMs: result.duration,
          };
          events.push(tre);
          await emit(tre);

          if (result.error) {
            toolErrors++;
          }
        }

        previousResults = stepToolResults;

        if (toolErrors >= maxToolErrors) {
          stoppedReason = 'max_tool_errors';
          finalContent = collectedTextParts.join('\n');
          const step: ReActStep = {
            iteration: iterations,
            prompt,
            systemPrompt: effectiveSystemPrompt,
            llmResponse: content,
            parsedToolCalls: stepParsedCalls,
            toolResults: stepToolResults,
            textOutput,
            durationMs: Date.now() - stepStart,
          };
          steps.push(step);
          break;
        }
      } else {
        stoppedReason = 'completed';
        finalContent = collectedTextParts.join('\n');
        const step: ReActStep = {
          iteration: iterations,
          prompt,
          systemPrompt: effectiveSystemPrompt,
          llmResponse: content,
          parsedToolCalls: [],
          toolResults: [],
          textOutput,
          durationMs: Date.now() - stepStart,
        };
        steps.push(step);
        break;
      }

      const step: ReActStep = {
        iteration: iterations,
        prompt,
        systemPrompt: effectiveSystemPrompt,
        llmResponse: content,
        parsedToolCalls: stepParsedCalls,
        toolResults: stepToolResults,
        textOutput,
        durationMs: Date.now() - stepStart,
      };
      steps.push(step);
    }

    if (iterations >= maxIterations && stoppedReason === 'completed') {
      stoppedReason = 'max_iterations';
    }

    finalContent = finalContent || collectedTextParts.join('\n');

    const doneEvent: DoneEvent = {
      type: 'done', agentId, runId, timestamp: now(), iteration: iterations,
      reason: stoppedReason, finalContent, totalIterations: iterations,
      totalToolCalls, totalDurationMs: Date.now() - startTime,
    };
    events.push(doneEvent);
    await emit(doneEvent);

    return this.buildResult(agentId, runId, task, finalContent, iterations, totalToolCalls, toolErrors, Date.now() - startTime, stoppedReason, events, steps);
  }

  private buildPrompt(task: string, previousResults: ToolResult[]): string {
    const parts: string[] = [task];
    if (previousResults.length > 0) {
      parts.push(buildToolResultsContext(previousResults));
    }
    return parts.join('\n');
  }

  private buildResult(
    agentId: string, runId: string, task: string,
    finalContent: string, iterations: number,
    toolCalls: number, toolErrors: number,
    duration: number, stoppedReason: RunStopReason,
    events: StreamEvent[], steps: ReActStep[],
  ): ReActResult {
    return {
      agentId, runId, task, finalContent,
      iterations, toolCalls, toolErrors,
      duration, stoppedReason,
      steps, events,
    };
  }
}
