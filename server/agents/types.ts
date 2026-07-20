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

import type { ToolPlanContext } from '../tools/descriptor-types';

import type { ToolRegistry } from './tool-registry';
import type { SandboxConfig } from './security/sandbox-types';

export interface RunConfig {
  agentId: string;
  task: string;
  systemPrompt?: string;
  model?: string;
  maxIterations?: number;
  maxToolErrors?: number;
  tools?: Tool[];
  toolRegistry?: ToolRegistry;
  planContext?: ToolPlanContext;
  onEvent?: StreamCallback;
  sandbox?: SandboxConfig;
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
