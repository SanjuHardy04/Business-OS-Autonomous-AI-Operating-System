import { describe, it, expect, beforeEach } from 'bun:test';
import { AgentSwarm } from '../swarm';
import { agentConfigStore } from '../agent-config-store';
import { AgentTemplateLibrary, seedDefaultTemplates } from '../templates';

describe('Dynamic Agent Swarms', () => {
  let swarm: AgentSwarm;
  let lib: AgentTemplateLibrary;
  beforeEach(() => {
    agentConfigStore.reset();
    lib = new AgentTemplateLibrary();
    seedDefaultTemplates(lib);
    swarm = new AgentSwarm(agentConfigStore, lib);
  });

  it('spawns N agents from a template', () => {
    const ids = swarm.spawn({ templateId: 'worker', count: 3, tasks: ['t1'] });
    expect(ids).toEqual(['worker-1', 'worker-2', 'worker-3']);
    ids.forEach(id => expect(agentConfigStore.get(id)).toBeTruthy());
  });

  it('rejects count < 1', () => {
    expect(() => swarm.spawn({ templateId: 'worker', count: 0, tasks: ['t'] })).toThrow(/BAD_COUNT/);
  });

  it('rejects empty tasks', () => {
    expect(() => swarm.spawn({ templateId: 'worker', count: 1, tasks: [] })).toThrow(/NO_TASKS/);
  });

  it('detects id conflict on respawn', () => {
    swarm.spawn({ templateId: 'worker', count: 2, tasks: ['t'] });
    expect(() => swarm.spawn({ templateId: 'worker', count: 2, tasks: ['t'] })).toThrow(/ID_CONFLICT/);
  });

  it('fanOut runs tasks and collects results', async () => {
    const res = await swarm.fanOut(
      [{ agentId: 'a1', task: 'do' }, { agentId: 'a2', task: 'do' }],
      async t => ({ agentId: t.agentId, task: t.task, output: `ran:${t.agentId}`, ok: true }),
    );
    expect(res).toHaveLength(2);
    expect(res[0].output).toBe('ran:a1');
    expect(res.every(r => r.ok)).toBe(true);
  });

  it('isolates failures per task', async () => {
    const res = await swarm.fanOut(
      [{ agentId: 'a1', task: 'ok' }, { agentId: 'a2', task: 'boom' }],
      async t => {
        if (t.task === 'boom') throw new Error('kaboom');
        return { agentId: t.agentId, task: t.task, output: 'fine', ok: true };
      },
    );
    expect(res.find(r => r.agentId === 'a2')?.ok).toBe(false);
    expect(res.find(r => r.agentId === 'a1')?.ok).toBe(true);
  });

  it('runSwarm spawns and fans out in one call', async () => {
    const res = await swarm.runSwarm(
      { templateId: 'researcher', count: 2, tasks: ['research x', 'research y'] },
      async t => ({ agentId: t.agentId, task: t.task, output: `done:${t.task}`, ok: true }),
    );
    expect(res).toHaveLength(2);
    expect(swarm.membersOf('researcher:researcher')).toHaveLength(2);
  });

  it('dissolves a swarm removing agents', () => {
    swarm.spawn({ templateId: 'worker', count: 2, tasks: ['t'] });
    const removed = swarm.dissolve('worker:worker');
    expect(removed).toBe(2);
    expect(agentConfigStore.get('worker-1')).toBeUndefined();
    expect(swarm.membersOf('worker:worker')).toEqual([]);
  });
});
