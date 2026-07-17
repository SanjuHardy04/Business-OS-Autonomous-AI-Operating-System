import { randomUUID } from 'crypto';

export type BreakpointType = 'before_llm' | 'after_llm' | 'before_tool' | 'after_tool' | 'on_error';

export type DevModeState = 'idle' | 'running' | 'paused' | 'stepping' | 'completed' | 'stopped';

export const BREAKPOINT_LABELS: Record<BreakpointType, string> = {
  before_llm: 'Before LLM Call',
  after_llm: 'After LLM Response',
  before_tool: 'Before Tool Execution',
  after_tool: 'After Tool Result',
  on_error: 'On Error',
};

export interface BreakpointHit {
  id: string;
  agentId: string;
  type: BreakpointType;
  timestamp: string;
  iteration: number;
  data: Record<string, unknown>;
}

export interface DevOverride {
  hookPoint: string;
  data: unknown;
  active: boolean;
}

export interface DevSessionConfig {
  agentId: string;
  breakpoints: BreakpointType[];
  maxHistory: number;
}

export class DevModeSession {
  readonly agentId: string;
  readonly createdAt: string;

  private _state: DevModeState = 'idle';
  private breakpoints = new Set<BreakpointType>();
  private history: BreakpointHit[] = [];
  private overrides = new Map<string, DevOverride>();
  private maxHistory: number;
  private currentHit: BreakpointHit | null = null;
  private stepResolve: (() => void) | null = null;
  private iteration = 0;

  constructor(config: DevSessionConfig) {
    this.agentId = config.agentId;
    this.createdAt = new Date().toISOString();
    this.maxHistory = config.maxHistory;
    for (const bp of config.breakpoints) this.breakpoints.add(bp);
  }

  get state(): DevModeState { return this._state; }

  start(): void {
    this._state = 'running';
    this.iteration = 0;
    this.history = [];
    this.overrides.clear();
    this.currentHit = null;
  }

  pause(): void {
    if (this._state === 'running' || this._state === 'stepping') {
      this._state = 'paused';
    }
  }

  resume(): void {
    if (this._state === 'paused') {
      this._state = 'running';
      if (this.stepResolve) {
        this.stepResolve();
        this.stepResolve = null;
      }
    }
  }

  step(): void {
    if (this._state === 'paused') {
      this._state = 'stepping';
      if (this.stepResolve) {
        this.stepResolve();
        this.stepResolve = null;
      }
    }
  }

  stop(): void {
    this._state = 'stopped';
    if (this.stepResolve) {
      this.stepResolve();
      this.stepResolve = null;
    }
  }

  complete(): void {
    this._state = 'completed';
    if (this.stepResolve) {
      this.stepResolve();
      this.stepResolve = null;
    }
  }

  hasBreakpoint(type: BreakpointType): boolean {
    return this.breakpoints.has(type);
  }

  addBreakpoint(type: BreakpointType): void {
    this.breakpoints.add(type);
  }

  removeBreakpoint(type: BreakpointType): void {
    this.breakpoints.delete(type);
  }

  getBreakpoints(): BreakpointType[] {
    return Array.from(this.breakpoints);
  }

  getCurrentHit(): BreakpointHit | null {
    return this.currentHit;
  }

  getHistory(filter?: BreakpointType): BreakpointHit[] {
    if (filter) return this.history.filter(h => h.type === filter);
    return [...this.history];
  }

  clearHistory(): void {
    this.history = [];
    this.currentHit = null;
  }

  setOverride(hookPoint: string, data: unknown): void {
    this.overrides.set(hookPoint, { hookPoint, data, active: true });
  }

  clearOverride(hookPoint: string): void {
    this.overrides.delete(hookPoint);
  }

  clearAllOverrides(): void {
    this.overrides.clear();
  }

  getOverride(hookPoint: string): unknown | null {
    const override = this.overrides.get(hookPoint);
    if (override && override.active) {
      this.overrides.delete(hookPoint);
      return override.data;
    }
    return null;
  }

  getOverrides(): DevOverride[] {
    return Array.from(this.overrides.values());
  }

  /**
   * Called by the agent runtime at each hook point.
   * Returns the override data if one was set, otherwise null.
   * If a breakpoint is set for this type, blocks until resume/step/stop is called.
   */
  async hitBreakpoint(type: BreakpointType, data: Record<string, unknown>): Promise<{ override: unknown | null; action: 'continue' | 'stop' }> {
    this.iteration++;
    const hit: BreakpointHit = {
      id: randomUUID().slice(0, 8),
      agentId: this.agentId,
      type,
      timestamp: new Date().toISOString(),
      iteration: this.iteration,
      data,
    };
    this.currentHit = hit;
    this.history.push(hit);

    // Trim history if over max
    if (this.history.length > this.maxHistory) {
      this.history = this.history.slice(this.history.length - this.maxHistory);
    }

    // Check for override first (takes priority over breakpoint)
    const override = this.getOverride(type);
    if (override !== null) {
      return { override, action: 'continue' };
    }

    // If no breakpoint set for this type, continue
    if (!this.breakpoints.has(type)) {
      return { override: null, action: 'continue' };
    }

    // Pause — wait for resume/step/stop
    this._state = 'paused';
    return new Promise(resolve => {
      this.stepResolve = () => {
        this.stepResolve = null;
        if (this._state === 'stopped') {
          resolve({ override: null, action: 'stop' });
        } else {
          resolve({ override: null, action: 'continue' });
        }
      };
    });
  }
}

export class DevModeManager {
  private sessions = new Map<string, DevModeSession>();

  createSession(agentId: string, breakpoints: BreakpointType[] = [], maxHistory = 100): DevModeSession {
    if (this.sessions.has(agentId)) {
      throw new Error(`Dev mode session already exists for agent "${agentId}"`);
    }
    const session = new DevModeSession({ agentId, breakpoints, maxHistory });
    this.sessions.set(agentId, session);
    return session;
  }

  getSession(agentId: string): DevModeSession | undefined {
    return this.sessions.get(agentId);
  }

  getOrCreateSession(agentId: string): DevModeSession {
    let session = this.sessions.get(agentId);
    if (!session) {
      session = new DevModeSession({ agentId, breakpoints: [], maxHistory: 100 });
      this.sessions.set(agentId, session);
    }
    return session;
  }

  removeSession(agentId: string): boolean {
    const session = this.sessions.get(agentId);
    if (session) {
      session.stop();
      return this.sessions.delete(agentId);
    }
    return false;
  }

  listSessions(): { agentId: string; state: DevModeState; breakpoints: BreakpointType[]; hitCount: number }[] {
    return Array.from(this.sessions.entries()).map(([agentId, session]) => ({
      agentId,
      state: session.state,
      breakpoints: session.getBreakpoints(),
      hitCount: session.getHistory().length,
    }));
  }

  clearAllSessions(): void {
    for (const session of this.sessions.values()) session.stop();
    this.sessions.clear();
  }

  getStats(): { totalSessions: number; activeSessions: number; pausedSessions: number } {
    let active = 0;
    let paused = 0;
    for (const s of this.sessions.values()) {
      if (s.state === 'running') active++;
      if (s.state === 'paused') paused++;
    }
    return { totalSessions: this.sessions.size, activeSessions: active, pausedSessions: paused };
  }
}

export const devModeManager = new DevModeManager();
