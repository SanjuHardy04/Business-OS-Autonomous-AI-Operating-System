import { z } from 'zod';

// ─── Zod Schemas ────────────────────────────────────────────────────

export const StackConfigSchema = z.object({
  minInstances: z.number().int().min(0).default(1),
  maxInstances: z.number().int().min(1).default(5),
  healthCheckPath: z.string().min(1).default('/health'),
  healthCheckPort: z.number().int().min(1).max(65535).default(3001),
  startupTimeoutMs: z.number().int().min(1000).max(300000).default(60000),
}).refine(
  (data) => data.minInstances <= data.maxInstances,
  { message: 'minInstances must be <= maxInstances' },
);
export type StackConfig = z.infer<typeof StackConfigSchema>;

export const BlueGreenConfigSchema = z.object({
  shadowRequestCount: z.number().int().min(1).default(5),
  switchTimeoutMs: z.number().int().min(1).default(120000),
  cooldownMs: z.number().int().min(0).default(300000),
  maxShadowRetries: z.number().int().min(1).default(3),
  healthCheckIntervalMs: z.number().int().min(100).default(5000),
  stack: StackConfigSchema.optional().default({
    minInstances: 1, maxInstances: 5, healthCheckPath: '/health', healthCheckPort: 3001, startupTimeoutMs: 60000,
  }),
});
export type BlueGreenConfig = z.infer<typeof BlueGreenConfigSchema>;

// ─── Types ───────────────────────────────────────────────────────────

export type StackLabel = 'blue' | 'green';
export type StackStatus = 'inactive' | 'healthy' | 'active' | 'draining' | 'failed';
export type DeployPhase = 'idle' | 'deploying' | 'healthy' | 'switching' | 'failed';

export interface StackState {
  label: StackLabel;
  version: string;
  status: StackStatus;
  healthCheckCount: number;
  lastError: string | null;
  deployedAt: string;
}

export interface ShadowResults {
  passed: number;
  failed: number;
  total: number;
  lastLatencyMs: number | null;
}

export interface DeployStatus {
  phase: DeployPhase;
  blue: StackState | null;
  green: StackState | null;
  activeLabel: StackLabel | null;
  shadowResults: ShadowResults;
  events: number;
}

export type DeployEventType =
  | 'initialized'
  | 'deployment_started'
  | 'deployment_healthy'
  | 'deployment_failed'
  | 'shadow_test_result'
  | 'traffic_switched'
  | 'rollback'
  | 'cleanup'
  | 'reset';

export interface DeployEvent {
  type: DeployEventType;
  timestamp: string;
  version?: string;
  label?: StackLabel | null;
  from?: StackLabel | null;
  to?: StackLabel | null;
  error?: string;
  passed?: boolean;
  latencyMs?: number;
  passedCount?: number;
  failedCount?: number;
}

// ─── BlueGreenDeployer ──────────────────────────────────────────────

export class BlueGreenDeployer {
  private config: BlueGreenConfig;
  private phase: DeployPhase = 'idle';
  private blue: StackState | null = null;
  private green: StackState | null = null;
  private activeLabel: StackLabel | null = null;
  private previousActiveLabel: StackLabel | null = null;
  private shadowResults: ShadowResults = { passed: 0, failed: 0, total: 0, lastLatencyMs: null };
  private consecutiveShadowFailures = 0;
  private history: DeployEvent[] = [];
  private listeners = new Set<(event: DeployEvent) => void>();

  constructor(config: BlueGreenConfigInput) {
    this.config = BlueGreenConfigSchema.parse(config);
  }

  // ─── Public API ────────────────────────────────────────────────────

  init(version: string): DeployEvent {
    if (!version) throw new Error('Version is required');
    if (this.blue) throw new Error('Already initialized');

    const now = new Date().toISOString();
    this.blue = createStack('blue', version, 'active', now);
    this.activeLabel = 'blue';
    this.phase = 'idle';

    return this.emit({ type: 'initialized', timestamp: now, version, label: 'blue' });
  }

  deployNew(version: string): DeployEvent {
    if (!version) throw new Error('Version is required');
    if (!this.blue) throw new Error('Not initialized — call init() first');
    if (this.green) throw new Error('Green stack already exists — cleanup or rollback first');
    if (version === this.blue.version) throw new Error(`Version ${version} is already the active stack`);

    const now = new Date().toISOString();
    this.green = createStack('green', version, 'inactive', now);
    this.phase = 'deploying';

    return this.emit({ type: 'deployment_started', timestamp: now, version, label: 'green' });
  }

  markHealthy(label: StackLabel): DeployEvent {
    const stack = this.getStack(label);
    stack.healthCheckCount++;
    if (stack.status !== 'active' && stack.status !== 'healthy') {
      stack.status = 'healthy';
    }
    this.phase = 'healthy';

    return this.emit({ type: 'deployment_healthy', timestamp: new Date().toISOString(), label });
  }

  markFailed(label: StackLabel, error: string): DeployEvent {
    const stack = this.getStack(label);
    stack.status = 'failed';
    stack.lastError = error;
    this.phase = 'failed';

    return this.emit({ type: 'deployment_failed', timestamp: new Date().toISOString(), label, error });
  }

  recordShadowResult(passed: boolean, latencyMs: number): DeployEvent {
    if (!this.green) throw new Error('No green stack to shadow test');

    this.shadowResults.total++;
    this.shadowResults.lastLatencyMs = latencyMs;
    if (passed) {
      this.shadowResults.passed++;
      this.consecutiveShadowFailures = 0;
    } else {
      this.shadowResults.failed++;
      this.consecutiveShadowFailures++;
      if (this.consecutiveShadowFailures >= this.config.maxShadowRetries) {
        this.green.status = 'failed';
        this.green.lastError = `Exceeded max consecutive shadow failures (${this.config.maxShadowRetries})`;
        this.phase = 'failed';
      }
    }

    return this.emit({
      type: 'shadow_test_result', timestamp: new Date().toISOString(),
      passed, latencyMs,
      passedCount: this.shadowResults.passed,
      failedCount: this.shadowResults.failed,
    });
  }

  switchActive(): DeployEvent {
    if (!this.blue) throw new Error('Not initialized');
    if (!this.green) throw new Error('No green stack to switch to');
    if (this.green.status !== 'healthy' && this.green.status !== 'active') {
      throw new Error(`Green stack is not healthy (status: ${this.green.status})`);
    }

    const now = new Date().toISOString();
    const fromLabel = this.activeLabel;
    const fromStack = fromLabel === 'blue' ? this.blue : this.green;
    const toStack = fromLabel === 'blue' ? this.green : this.blue;

    fromStack!.status = 'draining';
    toStack!.status = 'active';
    this.previousActiveLabel = this.activeLabel;
    this.activeLabel = this.activeLabel === 'blue' ? 'green' : 'blue';
    this.phase = 'idle';

    return this.emit({
      type: 'traffic_switched', timestamp: now,
      from: fromLabel, to: this.activeLabel,
    });
  }

  rollback(): DeployEvent {
    if (!this.activeLabel || !this.blue) throw new Error('Not initialized');

    const currentActive = this.activeLabel;
    const targetLabel = currentActive === 'blue' ? 'green' : 'blue';
    const targetStack = targetLabel === 'blue' ? this.blue : this.green;

    if (!targetStack || targetStack.status === 'failed' || targetStack.status === 'inactive') {
      throw new Error(`No healthy stack to rollback to (${targetLabel}: ${targetStack?.status ?? 'none'})`);
    }

    const now = new Date().toISOString();
    const fromStack = currentActive === 'blue' ? this.blue : this.green;
    fromStack!.status = 'draining';
    targetStack.status = 'active';
    this.activeLabel = targetLabel;
    this.phase = 'idle';

    return this.emit({
      type: 'rollback', timestamp: now,
      from: currentActive, to: targetLabel,
    });
  }

  cleanup(): DeployEvent {
    const draining = this.findDraining();
    const label = draining?.label ?? null;
    if (draining) {
      if (draining.label === 'blue') this.blue = null;
      else this.green = null;
    }

    return this.emit({ type: 'cleanup', timestamp: new Date().toISOString(), label });
  }

  reset(): void {
    this.phase = 'idle';
    this.blue = null;
    this.green = null;
    this.activeLabel = null;
    this.previousActiveLabel = null;
    this.shadowResults = { passed: 0, failed: 0, total: 0, lastLatencyMs: null };
    this.consecutiveShadowFailures = 0;
    this.history = [];
    this.listeners.clear();
  }

  // ─── Queries ──────────────────────────────────────────────────────

  getStatus(): DeployStatus {
    return {
      phase: this.phase,
      blue: this.blue ? { ...this.blue } : null,
      green: this.green ? { ...this.green } : null,
      activeLabel: this.activeLabel,
      shadowResults: { ...this.shadowResults },
      events: this.history.length,
    };
  }

  getHistory(limit = 50): DeployEvent[] {
    return this.history.slice(-limit);
  }

  clearHistory(): void {
    this.history = [];
  }

  isInitialized(): boolean {
    return this.blue !== null;
  }

  // ─── Events ───────────────────────────────────────────────────────

  on(callback: (event: DeployEvent) => void): () => void {
    this.listeners.add(callback);
    return () => { this.listeners.delete(callback); };
  }

  off(callback: (event: DeployEvent) => void): void {
    this.listeners.delete(callback);
  }

  // ─── Private ───────────────────────────────────────────────────────

  private getStack(label: StackLabel): StackState {
    const stack = label === 'blue' ? this.blue : this.green;
    if (!stack) throw new Error(`Stack '${label}' not found`);
    return stack;
  }

  private findDraining(): StackState | null {
    if (this.blue?.status === 'draining') return this.blue;
    if (this.green?.status === 'draining') return this.green;
    return null;
  }

  private emit(event: DeployEvent): DeployEvent {
    this.history.push(event);
    for (const cb of this.listeners) {
      try { cb(event); } catch {}
    }
    return event;
  }
}

export type BlueGreenConfigInput = z.input<typeof BlueGreenConfigSchema>;

// ─── Helpers ─────────────────────────────────────────────────────────

function createStack(label: StackLabel, version: string, status: StackStatus, timestamp: string): StackState {
  return { label, version, status, healthCheckCount: 0, lastError: null, deployedAt: timestamp };
}
