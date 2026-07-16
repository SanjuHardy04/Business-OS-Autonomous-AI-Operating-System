import { z } from 'zod';

export const CheckpointSchema = z.object({
  agentId: z.string().min(1),
  step: z.number().int().nonnegative(),
  takenAt: z.string(),
  state: z.record(z.string(), z.unknown()),
  messageCount: z.number().int().nonnegative().default(0),
});

export type Checkpoint = z.infer<typeof CheckpointSchema>;

export interface CheckpointConfig {
  interval: number;
  maxPerAgent: number;
}

const DEFAULT_CONFIG: CheckpointConfig = { interval: 3, maxPerAgent: 10 };

export class CheckpointManager {
  private readonly checkpoints = new Map<string, Checkpoint[]>();
  private readonly config: CheckpointConfig;
  private counters = new Map<string, number>();

  constructor(config: Partial<CheckpointConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  get interval(): number {
    return this.config.interval;
  }

  private key(agentId: string): string {
    return agentId;
  }

  shouldCheckpoint(agentId: string): boolean {
    const step = this.counters.get(this.key(agentId)) ?? 0;
    return step > 0 && step % this.config.interval === 0;
  }

  tick(agentId: string): void {
    const cur = this.counters.get(this.key(agentId)) ?? 0;
    this.counters.set(this.key(agentId), cur + 1);
  }

  save(agentId: string, state: Record<string, unknown>, messageCount = 0): Checkpoint {
    const step = this.counters.get(this.key(agentId)) ?? 0;
    const cp: Checkpoint = CheckpointSchema.parse({
      agentId,
      step,
      takenAt: new Date().toISOString(),
      state,
      messageCount,
    });
    const list = this.checkpoints.get(this.key(agentId)) ?? [];
    list.push(cp);
    while (list.length > this.config.maxPerAgent) {
      list.shift();
    }
    this.checkpoints.set(this.key(agentId), list);
    return cp;
  }

  latest(agentId: string): Checkpoint | undefined {
    const list = this.checkpoints.get(this.key(agentId));
    return list?.[list.length - 1];
  }

  all(agentId: string): Checkpoint[] {
    return [...(this.checkpoints.get(this.key(agentId)) ?? [])];
  }

  restore(agentId: string): Checkpoint {
    const cp = this.latest(agentId);
    if (!cp) {
      throw new Error(`No checkpoint for agent "${agentId}"`);
    }
    this.counters.set(this.key(agentId), cp.step);
    return cp;
  }

  clear(agentId?: string): void {
    if (agentId) {
      this.checkpoints.delete(this.key(agentId));
      this.counters.delete(this.key(agentId));
    } else {
      this.checkpoints.clear();
      this.counters.clear();
    }
  }
}

export const checkpointManager = new CheckpointManager();
