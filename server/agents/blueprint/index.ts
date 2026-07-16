import { z } from 'zod';

export const BlueprintLifecycleSchema = z.enum([
  'onboard',
  'deploy',
  'snapshot',
  'restore',
  'migrate',
  'uninstall',
]);

export type BlueprintLifecycle = z.infer<typeof BlueprintLifecycleSchema>;

export const VALID_BLUEPRINT_TRANSITIONS: Record<BlueprintLifecycle, BlueprintLifecycle[]> = {
  onboard: ['deploy', 'uninstall'],
  deploy: ['snapshot', 'migrate', 'uninstall'],
  snapshot: ['restore', 'deploy', 'uninstall'],
  restore: ['deploy', 'snapshot', 'migrate', 'uninstall'],
  migrate: ['deploy', 'snapshot', 'uninstall'],
  uninstall: ['onboard'],
};

export const AgentSnapshotSchema = z.object({
  agentId: z.string().min(1),
  version: z.string().min(1),
  takenAt: z.string(),
  config: z.record(z.string(), z.unknown()),
  memory: z.array(z.unknown()).default([]),
  credentials: z.array(z.string()).default([]),
  lifecycle: BlueprintLifecycleSchema,
});

export type AgentSnapshot = z.infer<typeof AgentSnapshotSchema>;

export class BlueprintStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlueprintStateError';
  }
}

export function canBlueprintTransition(from: BlueprintLifecycle, to: BlueprintLifecycle): boolean {
  return VALID_BLUEPRINT_TRANSITIONS[from].includes(to);
}

export class BlueprintSystem {
  private states = new Map<string, BlueprintLifecycle>();
  private snapshots = new Map<string, AgentSnapshot>();
  private snapshotsEnabled = true;

  setSnapshotsEnabled(enabled: boolean): void {
    this.snapshotsEnabled = enabled;
  }

  getState(agentId: string): BlueprintLifecycle | undefined {
    return this.states.get(agentId);
  }

  list(): { agentId: string; lifecycle: BlueprintLifecycle }[] {
    return [...this.states.entries()].map(([agentId, lifecycle]) => ({ agentId, lifecycle }));
  }

  transition(agentId: string, to: BlueprintLifecycle): BlueprintLifecycle {
    const from = this.states.get(agentId) ?? 'onboard';
    if (!canBlueprintTransition(from, to)) {
      throw new BlueprintStateError(`Invalid blueprint transition: ${from} -> ${to}`);
    }
    this.states.set(agentId, to);
    return to;
  }

  snapshot(agentId: string, config: Record<string, unknown>, memory: unknown[] = [], credentials: string[] = []): AgentSnapshot {
    const lifecycle = this.states.get(agentId) ?? 'deploy';
    if (!this.snapshotsEnabled) {
      throw new BlueprintStateError('Snapshotting is disabled');
    }
    const snap: AgentSnapshot = AgentSnapshotSchema.parse({
      agentId,
      version: new Date().toISOString(),
      takenAt: new Date().toISOString(),
      config,
      memory,
      credentials,
      lifecycle,
    });
    this.snapshots.set(agentId, snap);
    return snap;
  }

  restore(agentId: string): AgentSnapshot {
    const snap = this.snapshots.get(agentId);
    if (!snap) {
      throw new BlueprintStateError(`No snapshot exists for agent "${agentId}"`);
    }
    this.states.set(agentId, 'restore');
    return snap;
  }

  hasSnapshot(agentId: string): boolean {
    return this.snapshots.has(agentId);
  }

  uninstall(agentId: string): void {
    const from = this.states.get(agentId) ?? 'deploy';
    if (!canBlueprintTransition(from, 'uninstall')) {
      throw new BlueprintStateError(`Invalid blueprint transition: ${from} -> uninstall`);
    }
    this.states.set(agentId, 'uninstall');
    this.snapshots.delete(agentId);
  }

  reset(): void {
    this.states.clear();
    this.snapshots.clear();
  }
}

export const blueprintSystem = new BlueprintSystem();
