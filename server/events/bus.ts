import { z } from 'zod';

export const AgentEventKindSchema = z.enum([
  'agent_start',
  'agent_done',
  'tool_call',
  'tool_result',
  'checkpoint',
  'error',
]);

export type AgentEventKind = z.infer<typeof AgentEventKindSchema>;

export const AgentEventSchema = z.object({
  id: z.string().min(1),
  kind: AgentEventKindSchema,
  agentId: z.string().min(1),
  ts: z.number().int().nonnegative(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type AgentEvent = z.infer<typeof AgentEventSchema>;

export type EventFilter = (e: AgentEvent) => boolean;

export class EventBus {
  private listeners = new Map<string, Set<(e: AgentEvent) => void>>();
  private byKind = new Map<AgentEventKind, Set<(e: AgentEvent) => void>>();
  private history: AgentEvent[] = [];

  subscribe(fn: (e: AgentEvent) => void): () => void {
    return this.on('*', fn);
  }

  on(target: AgentEventKind | '*', fn: (e: AgentEvent) => void): () => void {
    const map = target === '*' ? this.listeners : this.byKind;
    const key = target === '*' ? '*' : target;
    let set = map.get(key as string);
    if (!set) {
      set = new Set();
      map.set(key as string, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit(raw: Omit<AgentEvent, 'id' | 'ts' | 'payload'> & Partial<Pick<AgentEvent, 'id' | 'ts' | 'payload'>>): AgentEvent {
    const event = AgentEventSchema.parse({
      id: raw.id ?? cryptoId(),
      ts: raw.ts ?? Date.now(),
      kind: raw.kind,
      agentId: raw.agentId,
      payload: raw.payload ?? {},
    });
    this.history.push(event);
    this.byKind.get(event.kind)?.forEach(fn => fn(event));
    this.listeners.get('*')?.forEach(fn => fn(event));
    return event;
  }

  historyOf(filter?: EventFilter): AgentEvent[] {
    return filter ? this.history.filter(filter) : [...this.history];
  }

  clear(): void {
    this.history = [];
    this.listeners.clear();
    this.byKind.clear();
  }
}

export const agentEventBus = new EventBus();

function cryptoId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
