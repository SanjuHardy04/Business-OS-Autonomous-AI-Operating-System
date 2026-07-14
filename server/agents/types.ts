import type { StreamCallback, StreamEvent, RunStopReason } from './stream-types';

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  toolCallId: string;
  name: string;
  result: unknown;
  error?: string;
  duration: number;
}

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute(args: Record<string, unknown>, context?: { agentId: string }): Promise<unknown>;
}

export interface RunConfig {
  agentId: string;
  task: string;
  systemPrompt?: string;
  model?: string;
  maxIterations?: number;
  maxToolErrors?: number;
  tools?: Tool[];
  onEvent?: StreamCallback;
}

export interface RunResult {
  agentId: string;
  runId: string;
  task: string;
  finalContent: string;
  iterations: number;
  toolCalls: number;
  toolErrors: number;
  duration: number;
  stoppedReason: RunStopReason;
  events: StreamEvent[];
}
