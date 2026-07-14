export type StreamEventType =
  | 'text_delta'
  | 'thinking_delta'
  | 'tool_call'
  | 'tool_result'
  | 'error'
  | 'done';

export interface StreamEventBase {
  agentId: string;
  runId: string;
  timestamp: string;
  iteration: number;
}

export interface TextDeltaEvent extends StreamEventBase {
  type: 'text_delta';
  delta: string;
}

export interface ThinkingDeltaEvent extends StreamEventBase {
  type: 'thinking_delta';
  delta: string;
}

export interface ToolCallEvent extends StreamEventBase {
  type: 'tool_call';
  name: string;
  args: Record<string, unknown>;
  toolCallId: string;
}

export interface ToolResultEvent extends StreamEventBase {
  type: 'tool_result';
  name: string;
  toolCallId: string;
  result: unknown;
  error?: string;
  durationMs: number;
}

export interface ErrorEvent extends StreamEventBase {
  type: 'error';
  code: string;
  message: string;
  fatal: boolean;
}

export interface DoneEvent extends StreamEventBase {
  type: 'done';
  reason: RunStopReason;
  finalContent: string;
  totalIterations: number;
  totalToolCalls: number;
  totalDurationMs: number;
}

export type StreamEvent =
  | TextDeltaEvent
  | ThinkingDeltaEvent
  | ToolCallEvent
  | ToolResultEvent
  | ErrorEvent
  | DoneEvent;

export type StreamCallback = (event: StreamEvent) => void | Promise<void>;

export type RunStopReason =
  | 'completed'
  | 'max_iterations'
  | 'max_tool_errors'
  | 'steering_stop'
  | 'error'
  | 'cancelled';
