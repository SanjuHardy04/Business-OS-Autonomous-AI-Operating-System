export type SteeringSignal = 'RUN' | 'PAUSE' | 'STOP' | 'RESTART';

export interface SteeringState {
  signal: SteeringSignal;
  reason?: string;
  timestamp: string;
}

export class SteeringController {
  private states = new Map<string, SteeringState>();

  setSignal(agentId: string, signal: SteeringSignal, reason?: string): SteeringState {
    const state: SteeringState = {
      signal,
      reason,
      timestamp: new Date().toISOString(),
    };
    this.states.set(agentId, state);
    return state;
  }

  getSignal(agentId: string): SteeringSignal {
    return this.states.get(agentId)?.signal ?? 'RUN';
  }

  clear(agentId: string): void {
    this.states.delete(agentId);
  }

  isRunning(agentId: string): boolean {
    return this.getSignal(agentId) === 'RUN';
  }

  isPaused(agentId: string): boolean {
    return this.getSignal(agentId) === 'PAUSE';
  }

  isStopped(agentId: string): boolean {
    return this.getSignal(agentId) === 'STOP';
  }

  getState(agentId: string): SteeringState | undefined {
    return this.states.get(agentId);
  }

  getAllStates(): Map<string, SteeringState> {
    return new Map(this.states);
  }
}

export const steeringController = new SteeringController();
