import { randomUUID } from 'crypto';
import { generate, generateStream } from '../ai/router';
import type { ToolResult, ToolDefinition, RunConfig, RunResult, Tool, ToolCall } from './types';
import type { StreamEvent, RunStopReason, StreamCallback, TextDeltaEvent, ToolCallEvent, ToolResultEvent, ErrorEvent, DoneEvent } from './stream-types';
import { steeringController } from './steering';
import { buildPromptFromRegistry, isToolAllowedInContext } from '../tools/descriptor';
import type { ToolPlanContext } from '../tools/descriptor-types';
import { ToolRegistry } from './tool-registry';
import { agentHealthMonitor } from './advanced/health-score';
import { agentPerformanceAnalytics } from './advanced/analytics';
import { Sandbox } from './security/sandbox';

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

function makeToolCallId(): string {
  return `tc_${randomUUID().slice(0, 8)}`;
}

function now(): string {
  return new Date().toISOString();
}

function buildToolSystemPrompt(tools: Tool[]): string {
  if (tools.length === 0) return '';
  const lines = tools.map(t => {
    const params = t.parameters
      ? JSON.stringify(t.parameters, null, 2)
      : '{}';
    return `- ${t.name}: ${t.description}\n  Parameters: ${params}`;
  });
  return [
    '',
    '## Available Tools',
    'You have access to the following tools. When you need to call a tool, respond with exactly:',
    '',
    '```tool_call',
    '{"name": "<tool_name>", "arguments": {<params>}}',
    '```',
    '',
    'After the tool executes, its result will be injected as:',
    '',
    '```tool_result',
    '{"name": "<tool_name>", "result": <value>, "error": <error_or_null>}',
    '```',
    '',
    'You may call multiple tools in one response. Use the results to continue the conversation.',
    '',
    ...lines,
    '',
    'If no tool is needed, just respond normally.',
    'Do not fabricate tool results. Always wait for actual tool execution output.',
  ].join('\n');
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

const concurrentRuns = new Set<string>();

export class AgentRuntime {
  async run(config: RunConfig): Promise<RunResult> {
    const runId = randomUUID();
    const {
      agentId,
      task,
      systemPrompt = '',
      model,
      maxIterations = DEFAULT_MAX_ITERATIONS,
      maxToolErrors = DEFAULT_MAX_TOOL_ERRORS,
      tools = [],
      toolRegistry,
      planContext,
      onEvent,
    } = config;

    if (concurrentRuns.has(agentId)) {
      throw new Error(`Agent "${agentId}" already has a running session`);
    }
    concurrentRuns.add(agentId);

    let sandbox: Sandbox | undefined;
    if (config.sandbox?.enabled) {
      sandbox = await Sandbox.create(agentId, config.sandbox);
    }

    const effectiveTools: Tool[] = toolRegistry ? toolRegistry.list() : tools;
    const events: StreamEvent[] = [];
    const emit = onEvent ?? ((_: StreamEvent) => {});
    const startTime = Date.now();
    const toolDefs: ToolDefinition[] = effectiveTools.map(t => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));

    const collectedTextParts: string[] = [];
    let iterations = 0;
    let toolCalls = 0;
    let toolErrors = 0;
    let stoppedReason: RunStopReason = 'completed';
    let finalContent = '';
    let previousResults: ToolResult[] = [];

    try {
      if (!task || !task.trim()) {
        stoppedReason = 'completed';
        finalContent = '';
        const doneEvent: DoneEvent = {
          type: 'done', agentId, runId, timestamp: now(), iteration: 0,
          reason: 'completed', finalContent: '', totalIterations: 0,
          totalToolCalls: 0, totalDurationMs: Date.now() - startTime,
        };
        events.push(doneEvent);
        await emit(doneEvent);
        return this.buildResult(agentId, runId, task, '', 0, 0, 0, Date.now() - startTime, 'completed', events);
      }

      while (iterations < maxIterations) {
        const signal = steeringController.getSignal(agentId);

        if (signal === 'STOP') {
          stoppedReason = 'steering_stop';
          break;
        }

        if (signal === 'RESTART') {
          steeringController.setSignal(agentId, 'RUN', 'RESTART handled — resuming');
        }

        while (signal === 'PAUSE') {
          await this.sleep(500);
          const currentSignal = steeringController.getSignal(agentId);
          if (currentSignal === 'STOP') {
            stoppedReason = 'steering_stop';
            break;
          }
          if (currentSignal === 'RESTART') {
            steeringController.setSignal(agentId, 'RUN', 'RESTART handled — resuming from PAUSE');
            break;
          }
          if (currentSignal === 'RUN') break;
        }

        if (stoppedReason === 'steering_stop') break;

        iterations++;

        const prompt = this.buildPrompt(task, previousResults);
        const toolPrompt = planContext
          ? buildPromptFromRegistry(tools, planContext)
          : buildToolSystemPrompt(tools);
        const effectiveSystemPrompt = [
          systemPrompt,
          toolPrompt,
        ].filter(Boolean).join('\n');

        let aiResponse;
        try {
          aiResponse = await generate(prompt, effectiveSystemPrompt || undefined, model, undefined, {
            agentId,
            taskType: 'reasoning',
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
          const td: TextDeltaEvent = {
            type: 'text_delta', agentId, runId, timestamp: now(), iteration: iterations,
            delta: textPart,
          };
          events.push(td);
          await emit(td);
        }

        const parsedCalls = parseToolCalls(content);

        if (parsedCalls.length === 0 || effectiveTools.length === 0) {
          stoppedReason = 'completed';
          finalContent = collectedTextParts.join('\n');
          break;
        }

        const results: ToolResult[] = [];

        for (const call of parsedCalls) {
          if (planContext && !isToolAllowedInContext(call.name, planContext)) {
            toolErrors++;
            const toolCallId = makeToolCallId();
            const tr: ToolResult = {
              toolCallId, name: call.name,
              result: null, error: `Tool "${call.name}" is not allowed in current context`,
              duration: 0,
            };
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: call.name, toolCallId, result: null,
              error: tr.error, durationMs: 0,
            };
            events.push(tre);
            await emit(tre);
            if (toolErrors >= maxToolErrors) break;
            continue;
          }

          const tool = effectiveTools.find(t => t.name === call.name);
          const toolCallId = makeToolCallId();
          toolCalls++;

          const tce: ToolCallEvent = {
            type: 'tool_call', agentId, runId, timestamp: now(), iteration: iterations,
            name: call.name, args: call.args, toolCallId,
          };
          events.push(tce);
          await emit(tce);

          if (!tool) {
            toolErrors++;
            const tr: ToolResult = {
              toolCallId, name: call.name,
              result: null, error: `Unknown tool: "${call.name}"`,
              duration: 0,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: call.name, toolCallId, result: null,
              error: tr.error, durationMs: 0,
            };
            events.push(tre);
            await emit(tre);
            continue;
          }

          const toolStart = Date.now();
          try {
            let execResult: unknown;
            if (sandbox) {
              const sandboxResult = await sandbox.executeTool({
                tool, args: call.args, agentId,
                execute: () => tool.execute(call.args, { agentId }),
              });
              if (sandboxResult.error) {
                throw new Error(sandboxResult.error);
              }
              execResult = sandboxResult.result;
            } else {
              execResult = await tool.execute(call.args, { agentId });
            }
            const elaped = Date.now() - toolStart;
            const tr: ToolResult = {
              toolCallId, name: call.name,
              result: execResult,
              duration: elaped,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: call.name, toolCallId, result: execResult,
              durationMs: elaped,
            };
            events.push(tre);
            await emit(tre);
          } catch (err) {
            toolErrors++;
            const elaped = Date.now() - toolStart;
            const errMsg = err instanceof Error ? err.message : String(err);
            const tr: ToolResult = {
              toolCallId, name: call.name,
              result: null, error: errMsg,
              duration: elaped,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: call.name, toolCallId, result: null,
              error: errMsg, durationMs: elaped,
            };
            events.push(tre);
            await emit(tre);
          }

          if (toolErrors >= maxToolErrors) {
            stoppedReason = 'max_tool_errors';
            break;
          }
        }

        previousResults = results;

        if (toolErrors >= maxToolErrors) {
          finalContent = collectedTextParts.join('\n');
          break;
        }
      }

      if (iterations >= maxIterations && stoppedReason === 'completed') {
        stoppedReason = 'max_iterations';
      }

      finalContent = finalContent || collectedTextParts.join('\n');

      const durationMs = Date.now() - startTime;
      const success = stoppedReason === 'completed' || stoppedReason === 'max_iterations';
      try {
        agentHealthMonitor.recordRun(agentId, success, durationMs, 0);
        agentPerformanceAnalytics.record({
          id: runId,
          agentId,
          taskId: runId,
          eventType: success ? 'complete' : 'fail',
          tokensIn: 0,
          tokensOut: 0,
          cost: 0,
          latencyMs: durationMs,
          success,
          errorMessage: success ? '' : `Stopped: ${stoppedReason}`,
        });
      } catch { /* non-blocking instrumentation */ }

      const doneEvent: DoneEvent = {
        type: 'done', agentId, runId, timestamp: now(), iteration: iterations,
        reason: stoppedReason, finalContent, totalIterations: iterations,
        totalToolCalls: toolCalls, totalDurationMs: durationMs,
      };
      events.push(doneEvent);
      await emit(doneEvent);

      return this.buildResult(agentId, runId, task, finalContent, iterations, toolCalls, toolErrors, durationMs, stoppedReason, events);
    } finally {
      concurrentRuns.delete(agentId);
    }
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
    events: StreamEvent[],
  ): RunResult {
    return {
      agentId, runId, task, finalContent,
      iterations, toolCalls, toolErrors,
      duration, stoppedReason, events,
    };
  }

  async runStream(config: RunConfig): Promise<RunResult> {
    const runId = randomUUID();
    const {
      agentId,
      task,
      systemPrompt = '',
      model,
      maxIterations = DEFAULT_MAX_ITERATIONS,
      maxToolErrors = DEFAULT_MAX_TOOL_ERRORS,
      tools = [],
      toolRegistry,
      planContext,
      onEvent,
    } = config;

    if (concurrentRuns.has(agentId)) {
      throw new Error(`Agent "${agentId}" already has a running session`);
    }
    concurrentRuns.add(agentId);

    let sandbox: Sandbox | undefined;
    if (config.sandbox?.enabled) {
      sandbox = await Sandbox.create(agentId, config.sandbox);
    }

    const events: StreamEvent[] = [];
    const effectiveToolsStream: Tool[] = toolRegistry ? toolRegistry.list() : tools;
    const emit = onEvent ?? ((_: StreamEvent) => {});
    const startTime = Date.now();

    const collectedTextParts: string[] = [];
    const collectedThinkingParts: string[] = [];
    let iterations = 0;
    let toolCalls = 0;
    let toolErrors = 0;
    let stoppedReason: RunStopReason = 'completed';
    let finalContent = '';
    let previousResults: ToolResult[] = [];

    try {
      if (!task || !task.trim()) {
        stoppedReason = 'completed';
        finalContent = '';
        const doneEvent: DoneEvent = {
          type: 'done', agentId, runId, timestamp: now(), iteration: 0,
          reason: 'completed', finalContent: '', totalIterations: 0,
          totalToolCalls: 0, totalDurationMs: Date.now() - startTime,
        };
        events.push(doneEvent);
        await emit(doneEvent);
        return this.buildResult(agentId, runId, task, '', 0, 0, 0, Date.now() - startTime, 'completed', events);
      }

      while (iterations < maxIterations) {
        const signal = steeringController.getSignal(agentId);

        if (signal === 'STOP') {
          stoppedReason = 'steering_stop';
          break;
        }

        if (signal === 'RESTART') {
          steeringController.setSignal(agentId, 'RUN', 'RESTART handled — resuming');
        }

        while (signal === 'PAUSE') {
          await this.sleep(500);
          const currentSignal = steeringController.getSignal(agentId);
          if (currentSignal === 'STOP') {
            stoppedReason = 'steering_stop';
            break;
          }
          if (currentSignal === 'RESTART') {
            steeringController.setSignal(agentId, 'RUN', 'RESTART handled — resuming from PAUSE');
            break;
          }
          if (currentSignal === 'RUN') break;
        }

        if (stoppedReason === 'steering_stop') break;

        iterations++;

        const prompt = this.buildPrompt(task, previousResults);
        const toolPrompt = planContext
          ? buildPromptFromRegistry(effectiveToolsStream, planContext)
          : buildToolSystemPrompt(effectiveToolsStream);
        const effectiveSystemPrompt = [
          systemPrompt,
          toolPrompt,
        ].filter(Boolean).join('\n');

        let streamComplete = false;
        let iterationToolCalls: ToolCallEvent[] = [];

        try {
          const stream = generateStream(prompt, effectiveSystemPrompt || undefined, model, undefined, {
            agentId,
            taskType: 'reasoning',
          });

          for await (const event of stream) {
            events.push(event);
            await emit(event);

            if (event.type === 'text_delta') {
              collectedTextParts.push(event.delta);
            } else if (event.type === 'thinking_delta') {
              collectedThinkingParts.push(event.delta);
            } else if (event.type === 'tool_call') {
              toolCalls++;
              iterationToolCalls.push(event);
            } else if (event.type === 'error') {
              if (event.fatal) {
                stoppedReason = 'error';
                finalContent = collectedTextParts.join('\n');
                streamComplete = true;
                break;
              }
            } else if (event.type === 'done') {
              if (event.reason === 'max_iterations') {
                stoppedReason = 'max_iterations';
              }
              finalContent = event.finalContent || collectedTextParts.join('\n');
              streamComplete = true;
              break;
            }
          }
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          const errorEvent: ErrorEvent = {
            type: 'error', agentId, runId, timestamp: now(), iteration: iterations,
            code: 'STREAM_FATAL', message: errMsg, fatal: true,
          };
          events.push(errorEvent);
          await emit(errorEvent);
          stoppedReason = 'error';
          finalContent = collectedTextParts.join('\n');
          break;
        }

        if (!streamComplete) {
          stoppedReason = 'error';
          finalContent = collectedTextParts.join('\n');
          const errorEvent: ErrorEvent = {
            type: 'error', agentId, runId, timestamp: now(), iteration: iterations,
            code: 'STREAM_INCOMPLETE', message: 'Stream ended without done event', fatal: false,
          };
          events.push(errorEvent);
          await emit(errorEvent);
          break;
        }

        if (stoppedReason === 'error') {
          break;
        }

        if (iterationToolCalls.length === 0) {
          stoppedReason = 'completed';
          finalContent = finalContent || collectedTextParts.join('\n');
          break;
        }

        const results: ToolResult[] = [];

        for (const tcEvent of iterationToolCalls) {
          if (planContext && !isToolAllowedInContext(tcEvent.name, planContext)) {
            toolErrors++;
            const tr: ToolResult = {
              toolCallId: tcEvent.toolCallId, name: tcEvent.name,
              result: null, error: `Tool "${tcEvent.name}" is not allowed in current context`,
              duration: 0,
            };
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: tcEvent.name, toolCallId: tcEvent.toolCallId, result: null,
              error: tr.error, durationMs: 0,
            };
            events.push(tre);
            await emit(tre);
            if (toolErrors >= maxToolErrors) break;
            continue;
          }

          const tool = effectiveToolsStream.find(t => t.name === tcEvent.name);

          if (!tool) {
            toolErrors++;
            const tr: ToolResult = {
              toolCallId: tcEvent.toolCallId, name: tcEvent.name,
              result: null, error: `Unknown tool: "${tcEvent.name}"`,
              duration: 0,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: tcEvent.name, toolCallId: tcEvent.toolCallId, result: null,
              error: tr.error, durationMs: 0,
            };
            events.push(tre);
            await emit(tre);
            continue;
          }

          const toolStart = Date.now();
          try {
            let execResult: unknown;
            if (sandbox) {
              const sandboxResult = await sandbox.executeTool({
                tool, args: tcEvent.args, agentId,
                execute: () => tool.execute(tcEvent.args, { agentId }),
              });
              if (sandboxResult.error) {
                throw new Error(sandboxResult.error);
              }
              execResult = sandboxResult.result;
            } else {
              execResult = await tool.execute(tcEvent.args, { agentId });
            }
            const elapsed = Date.now() - toolStart;
            const tr: ToolResult = {
              toolCallId: tcEvent.toolCallId, name: tcEvent.name,
              result: execResult,
              duration: elapsed,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: tcEvent.name, toolCallId: tcEvent.toolCallId, result: execResult,
              durationMs: elapsed,
            };
            events.push(tre);
            await emit(tre);
          } catch (err: unknown) {
            toolErrors++;
            const elapsed = Date.now() - toolStart;
            const errMsg = err instanceof Error ? err.message : String(err);
            const tr: ToolResult = {
              toolCallId: tcEvent.toolCallId, name: tcEvent.name,
              result: null, error: errMsg,
              duration: elapsed,
            };
            results.push(tr);
            const tre: ToolResultEvent = {
              type: 'tool_result', agentId, runId, timestamp: now(), iteration: iterations,
              name: tcEvent.name, toolCallId: tcEvent.toolCallId, result: null,
              error: errMsg, durationMs: elapsed,
            };
            events.push(tre);
            await emit(tre);
          }

          if (toolErrors >= maxToolErrors) {
            stoppedReason = 'max_tool_errors';
            break;
          }
        }

        previousResults = results;

        if (toolErrors >= maxToolErrors) {
          finalContent = collectedTextParts.join('\n');
          break;
        }
      }

      if (iterations >= maxIterations && stoppedReason === 'completed') {
        stoppedReason = 'max_iterations';
      }

      finalContent = finalContent || collectedTextParts.join('\n');

      const durationMs = Date.now() - startTime;
      const success = stoppedReason === 'completed' || stoppedReason === 'max_iterations';
      try {
        agentHealthMonitor.recordRun(agentId, success, durationMs, 0);
        agentPerformanceAnalytics.record({
          id: runId,
          agentId,
          taskId: runId,
          eventType: success ? 'complete' : 'fail',
          tokensIn: 0,
          tokensOut: 0,
          cost: 0,
          latencyMs: durationMs,
          success,
          errorMessage: success ? '' : `Stopped: ${stoppedReason}`,
        });
      } catch { /* non-blocking instrumentation */ }

      const doneEvent: DoneEvent = {
        type: 'done', agentId, runId, timestamp: now(), iteration: iterations,
        reason: stoppedReason, finalContent, totalIterations: iterations,
        totalToolCalls: toolCalls, totalDurationMs: durationMs,
      };
      events.push(doneEvent);
      await emit(doneEvent);

      return this.buildResult(agentId, runId, task, finalContent, iterations, toolCalls, toolErrors, durationMs, stoppedReason, events);
    } finally {
      concurrentRuns.delete(agentId);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const agentRuntime = new AgentRuntime();
