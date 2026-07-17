import { describe, it, expect } from 'bun:test';
import {
  MeshEngine,
  MeshNodeSchema,
  MeshNodeCapabilitySchema,
  MeshTaskSchema,
  MeshConfigSchema,
  MeshHealthSchema,
  MeshStatsSchema,
  RegisterNodeInputSchema,
  DelegateTaskInputSchema,
  MeshMessageSchema,
  agentMesh,
} from '../distributed-mesh';

function makeMesh(config?: any) {
  return new MeshEngine(config);
}

const sampleNode = {
  id: 'node-1',
  label: 'Worker Node 1',
  capabilities: ['react', 'tools'] as const,
  address: 'ws://10.0.0.1:8080',
};

const sampleTask = {
  type: 'react' as const,
  payload: { prompt: 'Analyze data' },
  priority: 3,
};

describe('DistributedMesh', () => {
  // ─── Zod Schemas ─────────────────────────────────────────────────

  describe('Zod schemas', () => {
    it('parses MeshNodeCapability', () => {
      expect(MeshNodeCapabilitySchema.parse('react')).toBe('react');
      expect(MeshNodeCapabilitySchema.parse('embeddings')).toBe('embeddings');
      expect(MeshNodeCapabilitySchema.parse('tools')).toBe('tools');
    });

    it('rejects invalid MeshNodeCapability', () => {
      expect(() => MeshNodeCapabilitySchema.parse('invalid')).toThrow();
    });

    it('parses MeshNodeSchema with defaults', () => {
      const n = MeshNodeSchema.parse({
        id: 'n1', label: 'Node', capabilities: ['react'],
        address: 'ws://host', connectedAt: '2024-01-01', lastHeartbeat: '2024-01-01',
      });
      expect(n.status).toBe('online');
      expect(n.version).toBe('1.0.0');
      expect(n.load).toBe(0);
      expect(n.maxConcurrentTasks).toBe(5);
      expect(n.activeTaskCount).toBe(0);
    });

    it('rejects MeshNodeSchema without required fields', () => {
      expect(() => MeshNodeSchema.parse({})).toThrow();
    });

    it('parses MeshTaskSchema with defaults', () => {
      const t = MeshTaskSchema.parse({
        id: 't1', type: 'tools', createdAt: '2024-01-01',
      });
      expect(t.status).toBe('pending');
      expect(t.payload).toEqual({});
      expect(t.priority).toBe(3);
    });

    it('parses MeshConfigSchema with defaults', () => {
      const c = MeshConfigSchema.parse({});
      expect(c.heartbeatIntervalMs).toBe(30000);
      expect(c.heartbeatTimeoutMs).toBe(90000);
      expect(c.maxNodes).toBe(50);
    });

    it('rejects invalid MeshConfig', () => {
      expect(() => MeshConfigSchema.parse({ maxNodes: -1 })).toThrow();
    });

    it('parses RegisterNodeInputSchema with defaults', () => {
      const r = RegisterNodeInputSchema.parse({
        id: 'n1', label: 'Node', capabilities: ['react'], address: 'ws://host',
      });
      expect(r.version).toBe('1.0.0');
      expect(r.maxConcurrentTasks).toBe(5);
    });

    it('rejects RegisterNodeInputSchema without id', () => {
      expect(() => RegisterNodeInputSchema.parse({ label: 'Node', capabilities: ['react'], address: 'ws://host' })).toThrow();
    });

    it('parses DelegateTaskInputSchema with defaults', () => {
      const d = DelegateTaskInputSchema.parse({ type: 'embeddings' });
      expect(d.payload).toEqual({});
      expect(d.priority).toBe(3);
    });

    it('parses MeshMessageSchema', () => {
      const m = MeshMessageSchema.parse({
        type: 'heartbeat', nodeId: 'n1', timestamp: '2024-01-01',
      });
      expect(m.payload).toEqual({});
    });

    it('parses MeshHealthSchema', () => {
      const h = MeshHealthSchema.parse({
        status: 'healthy', nodeCount: 3, onlineNodes: 2, activeTasks: 1, pendingTasks: 0, uptime: 1000,
      });
      expect(h.status).toBe('healthy');
    });

    it('parses MeshStatsSchema', () => {
      const s = MeshStatsSchema.parse({
        totalNodes: 5, onlineNodes: 3, totalTasksDelegated: 10, completedTasks: 7, failedTasks: 1, averageCompletionTimeMs: 500, capabilities: { react: 3 },
      });
      expect(s.completedTasks).toBe(7);
    });
  });

  // ─── Config ─────────────────────────────────────────────────────

  describe('config', () => {
    it('uses defaults', () => {
      const m = makeMesh();
      expect(m.getConfig().maxNodes).toBe(50);
      expect(m.getConfig().heartbeatIntervalMs).toBe(30000);
    });

    it('accepts overrides', () => {
      const m = makeMesh({ maxNodes: 10 });
      expect(m.getConfig().maxNodes).toBe(10);
    });

    it('updateConfig merges partial', () => {
      const m = makeMesh();
      m.updateConfig({ maxNodes: 20 });
      expect(m.getConfig().maxNodes).toBe(20);
      expect(m.getConfig().heartbeatIntervalMs).toBe(30000);
    });
  });

  // ─── Node Registration ──────────────────────────────────────────

  describe('registerNode', () => {
    it('registers a new node', () => {
      const m = makeMesh();
      const node = m.registerNode(sampleNode as any);
      expect(node.id).toBe('node-1');
      expect(node.status).toBe('online');
      expect(node.capabilities).toEqual(['react', 'tools']);
    });

    it('rejects registration at capacity', () => {
      const m = makeMesh({ maxNodes: 1 });
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      expect(() => m.registerNode({ id: 'n2', label: 'N2', capabilities: ['tools'], address: 'ws://h' })).toThrow('capacity');
    });

    it('updates existing node on re-registration', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'Old', capabilities: ['react'], address: 'ws://old' });
      const updated = m.registerNode({ id: 'n1', label: 'New', capabilities: ['react', 'tools'], address: 'ws://new' });
      expect(updated.label).toBe('New');
      expect(updated.capabilities).toEqual(['react', 'tools']);
      expect(updated.address).toBe('ws://new');
    });
  });

  // ─── Node Lifecycle ─────────────────────────────────────────────

  describe('node lifecycle', () => {
    it('unregisterNode removes node', () => {
      const m = makeMesh();
      m.registerNode(sampleNode as any);
      expect(m.unregisterNode('node-1')).toBe(true);
      expect(m.getNode('node-1')).toBeUndefined();
    });

    it('unregisterNode returns false for unknown node', () => {
      expect(makeMesh().unregisterNode('unknown')).toBe(false);
    });

    it('getNode returns node by id', () => {
      const m = makeMesh();
      m.registerNode(sampleNode as any);
      const node = m.getNode('node-1');
      expect(node).toBeDefined();
      expect(node!.label).toBe('Worker Node 1');
    });

    it('listNodes returns all nodes', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.registerNode({ id: 'n2', label: 'N2', capabilities: ['tools'], address: 'ws://h' });
      expect(m.listNodes().length).toBe(2);
    });

    it('listNodes filters by status', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const n2 = m.registerNode({ id: 'n2', label: 'N2', capabilities: ['tools'], address: 'ws://h' });
      m.markNodeOffline('n2');
      expect(m.listNodes('online').length).toBe(1);
      expect(m.listNodes('offline').length).toBe(1);
    });

    it('updateHeartbeat updates timestamp and status', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.markNodeOffline('n1');
      const ok = m.updateHeartbeat('n1');
      expect(ok).toBe(true);
      expect(m.getNode('n1')!.status).toBe('online');
    });

    it('updateHeartbeat returns false for unknown node', () => {
      expect(makeMesh().updateHeartbeat('unknown')).toBe(false);
    });

    it('markNodeOffline marks node offline', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.markNodeOffline('n1');
      expect(m.getNode('n1')!.status).toBe('offline');
    });

    it('getStaleNodes finds nodes with expired heartbeats', () => {
      const m = makeMesh();
      const node = m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      (node as any).lastHeartbeat = new Date(Date.now() - 200000).toISOString();
      const stale = m.getStaleNodes(100000);
      expect(stale.length).toBe(1);
      expect(stale[0].id).toBe('n1');
    });

    it('pruneStaleNodes marks stale nodes offline', () => {
      const m = makeMesh();
      const node = m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      (node as any).lastHeartbeat = new Date(Date.now() - 200000).toISOString();
      const count = m.pruneStaleNodes();
      expect(count).toBe(1);
      expect(m.getNode('n1')!.status).toBe('offline');
    });
  });

  // ─── Capability Matching ────────────────────────────────────────

  describe('capability matching', () => {
    it('findNodeForCapability finds capable online node', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react', 'tools'], address: 'ws://h' });
      m.registerNode({ id: 'n2', label: 'N2', capabilities: ['embeddings'], address: 'ws://h' });
      const found = m.findNodeForCapability('embeddings');
      expect(found).toBeDefined();
      expect(found!.id).toBe('n2');
    });

    it('findNodeForCapability skips offline nodes', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.markNodeOffline('n1');
      expect(m.findNodeForCapability('react')).toBeUndefined();
    });

    it('findNodeForCapability skips excluded nodes', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.registerNode({ id: 'n2', label: 'N2', capabilities: ['react'], address: 'ws://h' });
      const found = m.findNodeForCapability('react', new Set(['n1']));
      expect(found!.id).toBe('n2');
    });

    it('findNodeForCapability skips nodes at capacity', () => {
      const m = makeMesh();
      const node = m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h', maxConcurrentTasks: 1 });
      node.activeTaskCount = 1;
      const found = m.findNodeForCapability('react');
      expect(found).toBeUndefined();
    });

    it('countByCapability returns correct counts', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react', 'tools'], address: 'ws://h' });
      m.registerNode({ id: 'n2', label: 'N2', capabilities: ['embeddings', 'tools'], address: 'ws://h' });
      const counts = m.countByCapability();
      expect(counts.react).toBe(1);
      expect(counts.embeddings).toBe(1);
      expect(counts.tools).toBe(2);
    });
  });

  // ─── Task Delegation ────────────────────────────────────────────

  describe('delegateTask', () => {
    it('delegates task to capable node', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react', payload: { prompt: 'hello' } });
      expect(task.type).toBe('react');
      expect(task.status).toBe('assigned');
      expect(task.assignedTo).toBe('n1');
      expect(task.payload).toEqual({ prompt: 'hello' });
    });

    it('throws when no capable node available', () => {
      expect(() => makeMesh().delegateTask({ type: 'embeddings' })).toThrow('No available node');
    });

    it('delegates to preferred node', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.registerNode({ id: 'n2', label: 'N2', capabilities: ['react', 'tools'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'tools', preferredNodeId: 'n2' });
      expect(task.assignedTo).toBe('n2');
    });

    it('throws when preferred node not found', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      expect(() => m.delegateTask({ type: 'react', preferredNodeId: 'nope' })).toThrow('not available');
    });

    it('throws when preferred node is offline', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.markNodeOffline('n1');
      expect(() => m.delegateTask({ type: 'react', preferredNodeId: 'n1' })).toThrow('not available');
    });

    it('throws when preferred node lacks capability', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      expect(() => m.delegateTask({ type: 'tools', preferredNodeId: 'n1' })).toThrow('does not support');
    });

    it('throws when preferred node is at capacity', () => {
      const m = makeMesh();
      const node = m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h', maxConcurrentTasks: 1 });
      node.activeTaskCount = 1;
      expect(() => m.delegateTask({ type: 'react', preferredNodeId: 'n1' })).toThrow('at capacity');
    });

    it('increments activeTaskCount on delegate', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.delegateTask({ type: 'react' });
      expect(m.getNode('n1')!.activeTaskCount).toBe(1);
    });

    it('uses priority from input', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react', priority: 1 });
      expect(task.priority).toBe(1);
    });

    it('assigns unique task ids', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const t1 = m.delegateTask({ type: 'react' });
      const t2 = m.delegateTask({ type: 'react' });
      expect(t1.id).not.toBe(t2.id);
    });
  });

  // ─── Task Lifecycle ─────────────────────────────────────────────

  describe('task lifecycle', () => {
    it('completeTask marks task completed', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      const completed = m.completeTask(task.id, { analysis: 'done' });
      expect(completed!.status).toBe('completed');
      expect(completed!.result).toEqual({ analysis: 'done' });
      expect(completed!.completedAt).toBeDefined();
    });

    it('completeTask decrements activeTaskCount', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      expect(m.getNode('n1')!.activeTaskCount).toBe(1);
      m.completeTask(task.id, {});
      expect(m.getNode('n1')!.activeTaskCount).toBe(0);
    });

    it('completeTask returns undefined for unknown task', () => {
      expect(makeMesh().completeTask('unknown', {})).toBeUndefined();
    });

    it('completeTask is idempotent on already completed', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      m.completeTask(task.id, {});
      const result = m.completeTask(task.id, { again: true });
      expect(result!.status).toBe('completed');
      expect(result!.result).toEqual({});
    });

    it('failTask marks task failed', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      const failed = m.failTask(task.id, 'Timeout');
      expect(failed!.status).toBe('failed');
      expect(failed!.error).toBe('Timeout');
    });

    it('failTask decrements activeTaskCount', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      m.failTask(task.id, 'Error');
      expect(m.getNode('n1')!.activeTaskCount).toBe(0);
    });

    it('failTask returns undefined for unknown task', () => {
      expect(makeMesh().failTask('unknown', 'err')).toBeUndefined();
    });

    it('getTask returns task by id', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const task = m.delegateTask({ type: 'react' });
      expect(m.getTask(task.id)).toBeDefined();
    });

    it('getTask returns undefined for unknown id', () => {
      expect(makeMesh().getTask('unknown')).toBeUndefined();
    });

    it('listTasks returns all tasks', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.delegateTask({ type: 'react' });
      m.delegateTask({ type: 'react' });
      expect(m.listTasks().length).toBe(2);
    });

    it('listTasks filters by status', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const t1 = m.delegateTask({ type: 'react' });
      m.delegateTask({ type: 'react' });
      m.completeTask(t1.id, {});
      expect(m.listTasks('completed').length).toBe(1);
      expect(m.listTasks('assigned').length).toBe(1);
    });
  });

  // ─── Health & Stats ─────────────────────────────────────────────

  describe('health & stats', () => {
    it('getHealth returns healthy when nodes online', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const h = m.getHealth();
      expect(h.status).toBe('healthy');
      expect(h.nodeCount).toBe(1);
      expect(h.onlineNodes).toBe(1);
    });

    it('getHealth returns degraded when no nodes online', () => {
      const h = makeMesh().getHealth();
      expect(h.status).toBe('degraded');
    });

    it('getStats returns correct counts', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const t1 = m.delegateTask({ type: 'react' });
      const t2 = m.delegateTask({ type: 'react' });
      m.completeTask(t1.id, {});
      m.failTask(t2.id, 'err');
      const s = m.getStats();
      expect(s.totalNodes).toBe(1);
      expect(s.onlineNodes).toBe(1);
      expect(s.totalTasksDelegated).toBe(2);
      expect(s.completedTasks).toBe(1);
      expect(s.failedTasks).toBe(1);
    });

    it('getStats includes capability counts', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react', 'tools'], address: 'ws://h' });
      const s = m.getStats();
      expect(s.capabilities.react).toBe(1);
      expect(s.capabilities.tools).toBe(1);
    });
  });

  // ─── Export / Import / Clear ────────────────────────────────────

  describe('export / import / clear', () => {
    it('exportData returns serializable state', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      const exported = m.exportData();
      expect(exported.nodes.length).toBe(1);
      expect(exported.nodes[0][0]).toBe('n1');
      expect(exported.config.maxNodes).toBe(50);
    });

    it('importData restores state', () => {
      const m = makeMesh();
      const data = {
        nodes: [['n1', {
          id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h',
          connectedAt: '2024-01-01', lastHeartbeat: '2024-01-01',
          status: 'online', version: '1.0.0', load: 0,
          maxConcurrentTasks: 5, activeTaskCount: 0,
        }]] as [string, any][],
      };
      const result = m.importData(data);
      expect(result.nodesImported).toBe(1);
      expect(m.getNode('n1')).toBeDefined();
    });

    it('importData handles config', () => {
      const m = makeMesh();
      m.importData({ config: { maxNodes: 10 } });
      expect(m.getConfig().maxNodes).toBe(10);
    });

    it('clear removes all state', () => {
      const m = makeMesh();
      m.registerNode({ id: 'n1', label: 'N1', capabilities: ['react'], address: 'ws://h' });
      m.clear();
      expect(m.listNodes().length).toBe(0);
      expect(m.listTasks().length).toBe(0);
    });
  });

  // ─── Singleton ──────────────────────────────────────────────────

  describe('singleton', () => {
    it('agentMesh is a MeshEngine instance', () => {
      expect(agentMesh).toBeInstanceOf(MeshEngine);
    });
  });
});
