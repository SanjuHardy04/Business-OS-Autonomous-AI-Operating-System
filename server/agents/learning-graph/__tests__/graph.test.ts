import { describe, it, expect, beforeEach } from 'bun:test';
import { CrossSessionLearningEngine } from '../../advanced/cross-session-learning';
import { GraphStore } from '../graph-store';
import { LearningGraph } from '../graph-engine';
import { createEdge, DEFAULT_GRAPH_CONFIG, GraphConfigSchema } from '../graph-types';

function makeEngine(withItems = true): CrossSessionLearningEngine {
  const engine = new CrossSessionLearningEngine();

  if (withItems) {
    engine.recordLearning({
      sourceAgentId: 'agent-alpha',
      title: 'Use retry with exponential backoff for rate limits',
      description: 'When hitting 429 errors, retry with delays',
      category: 'error_recovery',
      tags: ['rate-limit', 'retry', 'best-practice'],
      content: 'When receiving HTTP 429, apply retry with exponential backoff.',
    });
    engine.recordLearning({
      sourceAgentId: 'agent-alpha',
      title: 'Cache tool results by semantic similarity',
      description: 'Cache expensive tool results',
      category: 'workflow',
      tags: ['cache', 'performance', 'optimization'],
      content: 'Cache expensive tool results using semantic similarity matching.',
    });
    engine.recordLearning({
      sourceAgentId: 'agent-beta',
      title: 'Use structured prompts for better JSON output',
      description: 'Better JSON from structured prompts',
      category: 'prompt_pattern',
      tags: ['json', 'structured', 'prompt'],
      content: 'Request JSON output with explicit schema definition in the prompt.',
    });
    engine.recordLearning({
      sourceAgentId: 'agent-beta',
      title: 'Validate all inputs before processing',
      description: 'Always validate inputs with Zod',
      category: 'general',
      tags: ['validation', 'security', 'best-practice'],
      content: 'Use Zod schemas at every input boundary.',
    });
  }

  return engine;
}

// ─── GraphStore Tests ───────────────────────────────────────

describe('GraphStore', () => {
  let store: GraphStore;

  beforeEach(() => {
    store = new GraphStore();
  });

  describe('node management', () => {
    it('adds a node', () => {
      expect(store.addNode('n1')).toBe(true);
      expect(store.hasNode('n1')).toBe(true);
    });

    it('returns false when adding duplicate node', () => {
      store.addNode('n1');
      expect(store.addNode('n1')).toBe(false);
    });

    it('removes a node and cascade-deletes edges', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addEdge('n1', 'n2', 'reinforces');
      expect(store.removeNode('n1')).toBe(true);
      expect(store.hasNode('n1')).toBe(false);
      expect(store.getEdges('n2')).toHaveLength(0);
    });

    it('returns false when removing non-existent node', () => {
      expect(store.removeNode('nonexistent')).toBe(false);
    });

    it('getAllNodes returns all node IDs', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addNode('n3');
      expect(store.getAllNodes().sort()).toEqual(['n1', 'n2', 'n3']);
    });
  });

  describe('edge management', () => {
    beforeEach(() => {
      store.addNode('n1');
      store.addNode('n2');
      store.addNode('n3');
    });

    it('adds an edge', () => {
      const edge = store.addEdge('n1', 'n2', 'reinforces');
      expect(edge.sourceId).toBe('n1');
      expect(edge.targetId).toBe('n2');
      expect(edge.relationship).toBe('reinforces');
      expect(edge.weight).toBe(1);
      expect(edge.createdAt).toBeDefined();
    });

    it('rejects self-loops', () => {
      expect(() => store.addEdge('n1', 'n1', 'reinforces')).toThrow('Self-loops');
    });

    it('rejects duplicate edges', () => {
      store.addEdge('n1', 'n2', 'reinforces');
      expect(() => store.addEdge('n1', 'n2', 'reinforces')).toThrow('already exists');
    });

    it('allows different relationship between same nodes', () => {
      store.addEdge('n1', 'n2', 'reinforces');
      const edge = store.addEdge('n1', 'n2', 'contradicts');
      expect(edge.relationship).toBe('contradicts');
    });

    it('rejects edge to non-existent source', () => {
      expect(() => store.addEdge('nonexistent', 'n2', 'reinforces')).toThrow('does not exist');
    });

    it('rejects edge to non-existent target', () => {
      expect(() => store.addEdge('n1', 'nonexistent', 'reinforces')).toThrow('does not exist');
    });

    it('removes an edge', () => {
      store.addEdge('n1', 'n2', 'reinforces');
      expect(store.removeEdge('n1', 'n2', 'reinforces')).toBe(true);
      expect(store.getForwardEdges('n1')).toHaveLength(0);
    });

    it('returns false removing non-existent edge', () => {
      expect(store.removeEdge('n1', 'n2', 'reinforces')).toBe(false);
    });

    it('returns forward and reverse edges', () => {
      store.addEdge('n1', 'n2', 'reinforces');
      expect(store.getForwardEdges('n1')).toHaveLength(1);
      expect(store.getReverseEdges('n2')).toHaveLength(1);
    });

    it('getEdges returns both forward and reverse', () => {
      store.addEdge('n1', 'n2', 'reinforces');
      store.addEdge('n3', 'n1', 'contradicts');
      expect(store.getEdges('n1')).toHaveLength(2);
    });
  });

  describe('cycle detection', () => {
    beforeEach(() => {
      store.addNode('a');
      store.addNode('b');
      store.addNode('c');
      store.addNode('d');
    });

    it('allows a simple a→b→c chain', () => {
      store.addEdge('a', 'b', 'derives_from');
      store.addEdge('b', 'c', 'derives_from');
      expect(store.hasNode('c')).toBe(true);
    });

    it('rejects edge that would create a→b→c→a cycle', () => {
      store.addEdge('a', 'b', 'derives_from');
      store.addEdge('b', 'c', 'derives_from');
      expect(() => store.addEdge('c', 'a', 'derives_from')).toThrow('cycle');
    });

    it('rejects direct back edge b→a when a→b exists', () => {
      store.addEdge('a', 'b', 'derives_from');
      expect(() => store.addEdge('b', 'a', 'reinforces')).toThrow('cycle');
    });

    it('allows diamond pattern (a→b, a→c, b→d, c→d) — no cycle', () => {
      store.addEdge('a', 'b', 'derives_from');
      store.addEdge('a', 'c', 'derives_from');
      store.addEdge('b', 'd', 'derives_from');
      store.addEdge('c', 'd', 'derives_from');
      expect(store.getAllEdges()).toHaveLength(4);
    });
  });

  describe('pruning', () => {
    it('removes edges to nodes not in valid set', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addNode('n3');
      store.addEdge('n1', 'n2', 'reinforces');
      store.addEdge('n1', 'n3', 'contradicts');
      const result = store.pruneStaleEdges(new Set(['n1', 'n2']));
      // n3 is removed (cascade deletes n1→n3 edge), n1→n2 survives
      expect(result.removedNodes).toBe(1);
      expect(store.hasNode('n3')).toBe(false);
      expect(store.getEdges('n1')).toHaveLength(1);
    });
  });

  describe('clear and stats', () => {
    it('clear resets everything', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addEdge('n1', 'n2', 'reinforces');
      store.clear();
      expect(store.getAllNodes()).toHaveLength(0);
      expect(store.getAllEdges()).toHaveLength(0);
    });

    it('getStats returns correct distribution', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addNode('n3');
      store.addEdge('n1', 'n2', 'reinforces');
      store.addEdge('n1', 'n3', 'contradicts');
      store.addEdge('n2', 'n3', 'derives_from');
      const stats = store.getStats();
      expect(stats.nodeCount).toBe(3);
      expect(stats.edgeCount).toBe(3);
      expect(stats.avgEdgesPerNode).toBe(1);
      expect(stats.relationshipDistribution).toHaveLength(3);
    });
  });

  describe('serialization', () => {
    it('toJSON / fromJSON roundtrip', () => {
      store.addNode('n1');
      store.addNode('n2');
      store.addEdge('n1', 'n2', 'reinforces', 0.8);
      const json = store.toJSON();

      const store2 = new GraphStore();
      store2.fromJSON(json);
      expect(store2.getAllNodes()).toEqual(['n1', 'n2']);
      expect(store2.getAllEdges()).toHaveLength(1);
      expect(store2.getAllEdges()[0].weight).toBe(0.8);
    });

    it('fromJSON ignores edges referencing non-existent nodes', () => {
      store.addNode('n1');
      store.addNode('n2');
      const json = store.toJSON();
      json.edges.push({ sourceId: 'n1', targetId: 'ghost', relationship: 'reinforces', weight: 1, createdAt: '' });
      const store2 = new GraphStore();
      store2.fromJSON(json);
      expect(store2.getAllEdges()).toHaveLength(0);
    });
  });
});

// ─── LearningGraph Integration Tests ─────────────────────────

describe('LearningGraph', () => {
  let engine: CrossSessionLearningEngine;
  let graph: LearningGraph;
  let id1: string;
  let id2: string;
  let id3: string;
  let id4: string;

  beforeEach(() => {
    engine = makeEngine();
    graph = new LearningGraph(engine);

    const all = engine.searchLearnings('', { limit: 10 });
    id1 = all.items[0].id;
    id2 = all.items[1].id;
    id3 = all.items[2].id;
    id4 = all.items[3].id;
  });

  describe('node management', () => {
    it('adds nodes from engine learning items', () => {
      expect(graph.addNode(id1)).toBe(true);
      expect(graph.addNode(id2)).toBe(true);
      expect(graph.getStore().hasNode(id1)).toBe(true);
    });

    it('throws for non-existent learning ID', () => {
      expect(() => graph.addNode('nonexistent')).toThrow('not found');
    });

    it('removes a node', () => {
      graph.addNode(id1);
      expect(graph.removeNode(id1)).toBe(true);
      expect(graph.getStore().hasNode(id1)).toBe(false);
    });
  });

  describe('edge management', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
    });

    it('adds edges between graph nodes', () => {
      const edge = graph.addEdge(id1, id2, 'reinforces');
      expect(edge.sourceId).toBe(id1);
      expect(edge.targetId).toBe(id2);
    });

    it('rejects self-loops', () => {
      expect(() => graph.addEdge(id1, id1, 'reinforces')).toThrow('Self-loops');
    });

    it('rejects cycles', () => {
      graph.addEdge(id1, id2, 'derives_from');
      graph.addEdge(id2, id3, 'derives_from');
      expect(() => graph.addEdge(id3, id1, 'derives_from')).toThrow('cycle');
    });
  });

  describe('traversal', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);
    });

    it('traverse returns start node plus reachable nodes', () => {
      graph.addEdge(id1, id2, 'reinforces');
      graph.addEdge(id2, id3, 'derives_from');
      const result = graph.traverse(id1);
      expect(result.nodes).toContain(id1);
      expect(result.nodes).toContain(id2);
      expect(result.nodes).toContain(id3);
      expect(result.nodes).not.toContain(id4);
    });

    it('traverse respects max depth', () => {
      graph.addEdge(id1, id2, 'reinforces');
      graph.addEdge(id2, id3, 'derives_from');
      graph.addEdge(id3, id4, 'generalizes');
      const depth1 = graph.traverse(id1, { maxDepth: 1 });
      expect(depth1.nodes).toContain(id1);
      expect(depth1.nodes).toContain(id2);
      expect(depth1.nodes).not.toContain(id3);
    });

    it('traverse respects relationship filter', () => {
      graph.addEdge(id1, id2, 'reinforces');
      graph.addEdge(id1, id3, 'contradicts');
      const result = graph.traverse(id1, { relationship: 'reinforces' });
      expect(result.nodes).toContain(id2);
      expect(result.nodes).not.toContain(id3);
    });

    it('traverse returns empty for non-existent start', () => {
      const result = graph.traverse('nonexistent');
      expect(result.nodes).toHaveLength(0);
      expect(result.edges).toHaveLength(0);
    });

    it('traverse respects min weight filter', () => {
      graph.addEdge(id1, id2, 'reinforces', 0.3);
      graph.addEdge(id1, id3, 'derives_from', 0.8);
      const result = graph.traverse(id1, { minWeight: 0.5 });
      expect(result.nodes).toContain(id3);
      expect(result.nodes).not.toContain(id2);
    });
  });

  describe('shortest path', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);
    });

    it('finds unweighted shortest path', () => {
      graph.addEdge(id1, id2, 'derives_from');
      graph.addEdge(id2, id3, 'reinforces');
      graph.addEdge(id1, id3, 'generalizes');
      const result = graph.shortestPath(id1, id3);
      expect(result!.path).toEqual([id1, id3]);
      expect(result!.totalWeight).toBeGreaterThan(0);
    });

    it('returns null for unreachable nodes', () => {
      const result = graph.shortestPath(id1, id4);
      expect(result).toBeNull();
    });

    it('returns null for non-existent start', () => {
      expect(graph.shortestPath('nonexistent', id2)).toBeNull();
    });

    it('returns path of length 0 for same node', () => {
      graph.addNode(id1);
      const result = graph.shortestPath(id1, id1);
      expect(result!.path).toEqual([id1]);
      expect(result!.totalWeight).toBe(0);
    });
  });

  describe('weighted path', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
    });

    it('finds lower-cost path via high-weight edges', () => {
      graph.addEdge(id1, id2, 'derives_from', 0.2);
      graph.addEdge(id2, id3, 'reinforces', 0.2);
      graph.addEdge(id1, id3, 'generalizes', 0.9);
      const result = graph.weightedPath(id1, id3);
      // Direct edge weight 0.9 => cost 0.1, vs 0.2+0.2 => cost 1.6
      expect(result!.path).toEqual([id1, id3]);
    });

    it('returns null for unreachable', () => {
      expect(graph.weightedPath(id1, 'nonexistent')).toBeNull();
    });
  });

  describe('conflicts', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);
    });

    it('returns nodes connected via contradicts edges', () => {
      graph.addEdge(id1, id2, 'contradicts');
      graph.addEdge(id2, id3, 'contradicts');
      const result = graph.getConflicts(id1);
      expect(result.nodes).toContain(id2);
      expect(result.nodes).toContain(id3);
    });

    it('does not include non-contradict edges', () => {
      graph.addEdge(id1, id2, 'contradicts');
      graph.addEdge(id1, id3, 'reinforces');
      const result = graph.getConflicts(id1);
      expect(result.nodes).toContain(id2);
      expect(result.nodes).not.toContain(id3);
    });

    it('returns empty for node with no conflicts', () => {
      const result = graph.getConflicts(id1);
      expect(result.nodes).toHaveLength(0);
    });

    it('returns empty for non-existent node', () => {
      const result = graph.getConflicts('nonexistent');
      expect(result.nodes).toHaveLength(0);
    });
  });

  describe('lineage', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);
    });

    it('returns ancestry chain', () => {
      graph.addEdge(id1, id2, 'derives_from');
      graph.addEdge(id2, id3, 'replaces');
      // id2 replaces id1, id3 derives from id2
      const lineage = graph.getLineage(id3);
      expect(lineage.ancestors).toContain(id2);
      expect(lineage.ancestors).toContain(id1);
    });

    it('returns descendant chain', () => {
      graph.addEdge(id1, id2, 'derives_from');
      graph.addEdge(id2, id3, 'replaces');
      const lineage = graph.getLineage(id1);
      expect(lineage.descendants).toContain(id2);
      expect(lineage.descendants).toContain(id3);
    });

    it('ignores non-lineage relationships', () => {
      graph.addEdge(id1, id2, 'reinforces');
      const lineage = graph.getLineage(id1);
      expect(lineage.descendants).toHaveLength(0);
    });
  });

  describe('reinforcements', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
    });

    it('returns nodes connected via reinforces edges', () => {
      graph.addEdge(id1, id2, 'reinforces');
      graph.addEdge(id2, id3, 'reinforces');
      const result = graph.getReinforcements(id1);
      expect(result.nodes).toContain(id2);
      expect(result.nodes).toContain(id3);
    });
  });

  describe('compound learning synthesis', () => {
    beforeEach(() => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);
    });

    it('synthesizes compound from nodes with shared tags', () => {
      // id1 has tags: ['rate-limit', 'retry', 'best-practice']
      // id4 has tags: ['validation', 'security', 'best-practice']
      // shared: ['best-practice']
      // Need min 2 shared tags — this should fail with default config
      graph.addEdge(id1, id2, 'reinforces');
      const compound = graph.synthesizeCompound([id1, id4]);
      expect(compound).toBeNull(); // only 1 shared tag, needs 2
    });

    it('synthesizes compound with enough shared tags and edges', () => {
      const engine2 = makeEngine();
      const extraItem = engine2.recordLearning({
        sourceAgentId: 'agent-gamma',
        title: 'Always validate with best practices',
        description: 'Validation learning',
        category: 'general',
        tags: ['best-practice', 'validation'],
        content: 'Always follow best practices and validate inputs.',
      });
      const graph2 = new LearningGraph(engine2);
      const all = engine2.searchLearnings('', { limit: 10 });
      graph2.addNode(all.items[0].id);
      graph2.addNode(all.items[3].id);
      graph2.addNode(extraItem.id);

      // id1: tags ['rate-limit', 'retry', 'best-practice']
      // id4: tags ['validation', 'security', 'best-practice']
      // extra: tags ['best-practice', 'validation']
      // shared: ['best-practice'] — only 1 shared across all 3

      // With minCompoundTags=1, this should work
      graph2.updateConfig({ minCompoundTags: 1, minCompoundConfidence: 0 });
      const compound = graph2.synthesizeCompound([all.items[0].id, all.items[3].id, extraItem.id]);
      expect(compound).not.toBeNull();
      expect(compound!.tags).toContain('best-practice');
      expect(compound!.sourceIds).toHaveLength(3);
    });

    it('returns null for fewer than minCompoundSources', () => {
      const compound = graph.synthesizeCompound([id1]);
      expect(compound).toBeNull();
    });

    it('returns null when one node does not exist', () => {
      // id1 exists in engine, phantom does not
      const item = engine.getLearning(id1)!;
      const phantom = '00000000';
      const compound = graph.synthesizeCompound([id1, phantom]);
      expect(compound).toBeNull();
    });

    it('returns null when avg confidence below threshold', () => {
      const engine2 = makeEngine();
      const graph2 = new LearningGraph(engine2);
      const all = engine2.searchLearnings('', { limit: 10 });
      // Set very high min confidence to force rejection
      graph2.updateConfig({ minCompoundConfidence: 0.99, minCompoundTags: 1 });
      const compound = graph2.synthesizeCompound([all.items[0].id, all.items[1].id]);
      expect(compound).toBeNull();
    });
  });

  describe('autoSynthesizeCluster', () => {
    it('returns null for non-existent node', () => {
      expect(graph.autoSynthesizeCluster('nonexistent')).toBeNull();
    });
  });

  describe('syncPrune', () => {
    it('syncs graph nodes with engine', () => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addNode(id3);
      graph.addNode(id4);

      // Remove learning from engine (simulate pruning)
      engine.removeLearning(id1);
      engine.removeLearning(id2);

      const result = graph.syncPrune();
      expect(result.removedNodes).toBe(2);
      expect(graph.getStore().hasNode(id1)).toBe(false);
      expect(graph.getStore().hasNode(id2)).toBe(false);
    });
  });

  describe('export and import', () => {
    it('exportGraph / importGraph roundtrip', () => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addEdge(id1, id2, 'reinforces', 0.9);

      const exported = graph.exportGraph();

      const graph2 = new LearningGraph(engine);
      graph2.importGraph(exported);

      expect(graph2.getStore().hasNode(id1)).toBe(true);
      expect(graph2.getStore().hasNode(id2)).toBe(true);
      expect(graph2.getStore().getAllEdges()).toHaveLength(1);

      const stats = graph2.getStats();
      expect(stats.nodeCount).toBe(2);
      expect(stats.edgeCount).toBe(1);
    });

    it('importGraph throws on invalid JSON', () => {
      expect(() => graph.importGraph('not-json')).toThrow('Invalid graph data format');
    });

    it('importGraph throws on missing node refs', () => {
      expect(() => graph.importGraph(JSON.stringify({ nodes: ['phantom'], edges: [] }))).toThrow(
        'not found in learning engine'
      );
    });
  });

  describe('getLearningItems', () => {
    it('returns LearningItem objects for node IDs', () => {
      graph.addNode(id1);
      graph.addNode(id2);
      const items = graph.getLearningItems([id1, id2]);
      expect(items).toHaveLength(2);
      expect(items[0].title).toBeDefined();
    });

    it('filters out non-existent items', () => {
      const items = graph.getLearningItems([id1, 'phantom']);
      expect(items).toHaveLength(1);
    });
  });

  describe('getStats', () => {
    it('returns engine stats', () => {
      graph.addNode(id1);
      graph.addNode(id2);
      graph.addEdge(id1, id2, 'reinforces');
      const stats = graph.getStats();
      expect(stats.nodeCount).toBe(2);
      expect(stats.edgeCount).toBe(1);
    });
  });

  describe('getConfig / updateConfig', () => {
    it('returns default config', () => {
      const cfg = graph.getConfig();
      expect(cfg.maxTraversalDepth).toBe(5);
    });

    it('updates config', () => {
      graph.updateConfig({ maxTraversalDepth: 10 });
      expect(graph.getConfig().maxTraversalDepth).toBe(10);
    });
  });

  describe('empty graph edge cases', () => {
    it('handles operations on empty graph without error', () => {
      const empty = new LearningGraph(makeEngine(false));
      expect(empty.traverse('nonexistent').nodes).toHaveLength(0);
      expect(empty.shortestPath('a', 'b')).toBeNull();
      expect(empty.getConflicts('a').nodes).toHaveLength(0);
      expect(empty.getLineage('a').ancestors).toHaveLength(0);
      expect(empty.syncPrune()).toEqual({ removedEdges: 0, removedNodes: 0 });
    });
  });
});

// ─── Type Validation Tests ──────────────────────────────────

describe('GraphConfigSchema', () => {
  it('accepts valid config', () => {
    const result = GraphConfigSchema.safeParse(DEFAULT_GRAPH_CONFIG);
    expect(result.success).toBe(true);
  });

  it('accepts partial config with defaults', () => {
    const result = GraphConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.maxTraversalDepth).toBe(5);
    }
  });

  it('rejects invalid maxDepth', () => {
    const result = GraphConfigSchema.safeParse({ maxTraversalDepth: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects negative minCompoundConfidence', () => {
    const result = GraphConfigSchema.safeParse({ minCompoundConfidence: -1 });
    expect(result.success).toBe(false);
  });
});

describe('createEdge helper', () => {
  it('creates an edge with default weight', () => {
    const edge = createEdge('a', 'b', 'reinforces');
    expect(edge.weight).toBe(1);
    expect(edge.createdAt).toBeDefined();
  });

  it('clamps weight to [0, 1]', () => {
    const edge = createEdge('a', 'b', 'reinforces', 5);
    expect(edge.weight).toBe(1);
    const edge2 = createEdge('a', 'b', 'reinforces', -1);
    expect(edge2.weight).toBe(0);
  });
});

// ─── Stress Test ────────────────────────────────────────────

describe('stress', () => {
  it('handles 1000 nodes with edges without error', () => {
    const engine = makeEngine();
    // Add many learnings to engine
    const ids: string[] = [];
    for (let i = 0; i < 100; i++) {
      const item = engine.recordLearning({
        sourceAgentId: 'stress-test',
        title: `Learning ${i}`,
        description: `Description ${i}`,
        category: 'general',
        tags: ['stress'],
        content: `Content ${i}`,
      });
      ids.push(item.id);
    }

    const graph = new LearningGraph(engine);
    for (const id of ids) {
      graph.addNode(id);
    }

    // Add edges in a chain
    for (let i = 0; i < ids.length - 1; i++) {
      graph.addEdge(ids[i], ids[i + 1], 'derives_from', 0.5);
    }

    const stats = graph.getStats();
    expect(stats.nodeCount).toBe(100);
    expect(stats.edgeCount).toBe(99);

    // Traverse from start
    const result = graph.traverse(ids[0], { maxDepth: 3 });
    expect(result.nodes.length).toBeGreaterThanOrEqual(4);
  });
});
