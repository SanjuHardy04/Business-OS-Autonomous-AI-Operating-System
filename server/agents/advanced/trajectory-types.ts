export const EVENT_TYPES = ['text_delta', 'thinking_delta', 'tool_call', 'tool_result', 'error', 'done'] as const;
export type EventType = typeof EVENT_TYPES[number];

export interface TrajectoryEvent {
  type: EventType;
  iteration: number;
  timestamp: string;
  data: Record<string, unknown>;
}

export interface TrajectoryStats {
  totalIterations: number;
  totalEvents: number;
  toolCallCount: number;
  errorCount: number;
  totalDurationMs: number;
  stoppedReason: string;
  tokenEstimate: number;
}

export interface TrajectoryRecord {
  id: string;
  agentId: string;
  runId: string;
  task: string;
  events: TrajectoryEvent[];
  stats: TrajectoryStats;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export const REPLAY_MODES = ['auto', 'step', 'jump'] as const;
export type ReplayMode = typeof REPLAY_MODES[number];

export interface ReplaySession {
  id: string;
  trajectoryId: string;
  mode: ReplayMode;
  speed: number;
  currentPosition: number;
  isPaused: boolean;
  startedAt: string;
  lastStepAt: string;
}

export interface ReplayStepResult {
  sessionId: string;
  event: TrajectoryEvent;
  currentPosition: number;
  totalEvents: number;
  isComplete: boolean;
}

export interface TrajectorySearchQuery {
  agentId?: string;
  text?: string;
  eventType?: string;
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  offset?: number;
}

export interface TrajectoryListResult {
  trajectories: TrajectoryRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface TrajectoryHealth {
  status: string;
  trajectoryCount: number;
  totalEvents: number;
  oldestTrajectory: string | null;
  newestTrajectory: string | null;
}
