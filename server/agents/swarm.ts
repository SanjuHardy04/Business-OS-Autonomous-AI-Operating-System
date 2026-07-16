import { z } from 'zod';
import { agentConfigStore } from './agent-config-store';
import { agentTemplateLibrary, seedDefaultTemplates, type AgentTemplateLibrary } from './templates';

export const SwarmTaskSchema = z.object({
  agentId: z.string().min(1),
  task: z.string().min(1),
});
export type SwarmTask = z.infer<typeof SwarmTaskSchema>;

export const SwarmResultSchema = z.object({
  agentId: z.string().min(1),
  task: z.string().min(1),
  output: z.string().default(''),
  ok: z.boolean().default(true),
});
export type SwarmResult = z.infer<typeof SwarmResultSchema>;

export type TaskRunner = (task: SwarmTask) => Promise<SwarmResult> | SwarmResult;

export interface SpawnOptions {
  templateId: string;
  count: number;
  prefix?: string;
  tasks: string[];
}

export class AgentSwarm {
  private readonly members = new Map<string, Set<string>>();

  constructor(
    private readonly store = agentConfigStore,
    private readonly templates: AgentTemplateLibrary = agentTemplateLibrary,
  ) {
    seedDefaultTemplates(this.templates);
  }

  spawn(opts: SpawnOptions): string[] {
    if (opts.count < 1) throw new Error('[BAD_COUNT] Swarm count must be >= 1');
    if (opts.tasks.length === 0) throw new Error('[NO_TASKS] Swarm requires at least one task');
    const prefix = opts.prefix ?? opts.templateId;
    const ids: string[] = [];
    for (let i = 0; i < opts.count; i++) {
      const id = `${prefix}-${i + 1}`;
      if (this.store.get(id)) {
        throw new Error(`[ID_CONFLICT] Agent "${id}" already exists`);
      }
      const cfg = this.templates.instantiate(opts.templateId, { id });
      this.store.save(cfg);
      ids.push(id);
    }
    this.members.set(this.swarmKey(opts.templateId, prefix), new Set(ids));
    return ids;
  }

  membersOf(key: string): string[] {
    return [...(this.members.get(key) ?? [])];
  }

  async fanOut(tasks: SwarmTask[], runner: TaskRunner): Promise<SwarmResult[]> {
    return Promise.all(tasks.map(t => safeRun(t, runner)));
  }

  async runSwarm(opts: SpawnOptions, runner: TaskRunner): Promise<SwarmResult[]> {
    const ids = this.spawn(opts);
    const tasks: SwarmTask[] = ids.map((id, i) => ({
      agentId: id,
      task: opts.tasks[i % opts.tasks.length],
    }));
    return this.fanOut(tasks, runner);
  }

  dissolve(key: string): number {
    const ids = this.members.get(key);
    if (!ids) return 0;
    let removed = 0;
    ids.forEach(id => {
      if (this.store.delete(id)) removed++;
    });
    this.members.delete(key);
    return removed;
  }

  private swarmKey(templateId: string, prefix: string): string {
    return `${templateId}:${prefix}`;
  }
}

async function safeRun(task: SwarmTask, runner: TaskRunner): Promise<SwarmResult> {
  try {
    const r = await runner(task);
    return SwarmResultSchema.parse(r);
  } catch (err) {
    return SwarmResultSchema.parse({
      agentId: task.agentId,
      task: task.task,
      output: err instanceof Error ? err.message : String(err),
      ok: false,
    });
  }
}

export const agentSwarm = new AgentSwarm();
