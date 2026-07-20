import { type GraphEdge, type GraphRelationship, type GraphStats, DEFAULT_GRAPH_CONFIG, type GraphConfig } from './graph-types';
import { GRAPH_RELATIONSHIPS } from './graph-types';

export class GraphStore {
  private forward = new Map<string, GraphEdge[]>();
  private reverse = new Map<string, GraphEdge[]>();
  private nodes = new Set<string>();
  private config: GraphConfig;

  constructor(config?: Partial<GraphConfig>) {
    this.config = { ...DEFAULT_GRAPH_CONFIG, ...config };
  }

  addNode(learningId: string): boolean {
    if (this.nodes.has(learningId)) return false;
    this.nodes.add(learningId);
    this.forward.set(learningId, []);
    this.reverse.set(learningId, []);
    return true;
  }

  hasNode(learningId: string): boolean {
    return this.nodes.has(learningId);
  }

  addEdge(sourceId: string, targetId: string, relationship: GraphRelationship, weight = 1): GraphEdge {
    if (sourceId === targetId) {
      throw new Error('Self-loops are not allowed');
    }
    if (!this.nodes.has(sourceId)) {
      throw new Error(`Source node '${sourceId}' does not exist`);
    }
    if (!this.nodes.has(targetId)) {
      throw new Error(`Target node '${targetId}' does not exist`);
    }

    const existing = this.forward.get(sourceId) ?? [];
    if (existing.some(e => e.targetId === targetId && e.relationship === relationship)) {
      throw new Error(`Edge already exists: ${sourceId} --[${relationship}]--> ${targetId}`);
    }

    if (this.wouldCreateCycle(targetId, sourceId)) {
      throw new Error(`Edge would create a cycle: ${sourceId} --[${relationship}]--> ${targetId}`);
    }

    const edge: GraphEdge = {
      sourceId,
      targetId,
      relationship,
      weight: Math.max(0, Math.min(1, weight)),
      createdAt: new Date().toISOString(),
    };

    this.forward.get(sourceId)!.push(edge);
    this.reverse.get(targetId)!.push(edge);
    return edge;
  }

  removeNode(learningId: string): boolean {
    if (!this.nodes.has(learningId)) return false;
    this.forward.delete(learningId);
    this.reverse.delete(learningId);
    this.nodes.delete(learningId);

    for (const [id, edges] of this.forward) {
      this.forward.set(id, edges.filter(e => e.targetId !== learningId));
    }
    for (const [id, edges] of this.reverse) {
      this.reverse.set(id, edges.filter(e => e.sourceId !== learningId));
    }
    return true;
  }

  removeEdge(sourceId: string, targetId: string, relationship: GraphRelationship): boolean {
    const fwd = this.forward.get(sourceId);
    if (!fwd) return false;
    const idx = fwd.findIndex(e => e.targetId === targetId && e.relationship === relationship);
    if (idx === -1) return false;
    fwd.splice(idx, 1);

    const rev = this.reverse.get(targetId);
    if (rev) {
      const revIdx = rev.findIndex(e => e.sourceId === sourceId && e.relationship === relationship);
      if (revIdx !== -1) rev.splice(revIdx, 1);
    }
    return true;
  }

  getEdges(nodeId: string): GraphEdge[] {
    const fwd = this.forward.get(nodeId) ?? [];
    const rev = this.reverse.get(nodeId) ?? [];
    return [...fwd, ...rev];
  }

  getForwardEdges(nodeId: string): GraphEdge[] {
    return this.forward.get(nodeId) ?? [];
  }

  getReverseEdges(nodeId: string): GraphEdge[] {
    return this.reverse.get(nodeId) ?? [];
  }

  getAllNodes(): string[] {
    return Array.from(this.nodes);
  }

  getAllEdges(): GraphEdge[] {
    const seen = new Set<string>();
    const edges: GraphEdge[] = [];
    for (const list of this.forward.values()) {
      for (const edge of list) {
        const key = `${edge.sourceId}|${edge.targetId}|${edge.relationship}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push(edge);
        }
      }
    }
    return edges;
  }

  pruneStaleEdges(validNodeIds: Set<string>): { removedEdges: number; removedNodes: number } {
    let removedEdges = 0;
    let removedNodes = 0;

    const staleNodes: string[] = [];
    for (const nodeId of this.nodes) {
      if (!validNodeIds.has(nodeId)) {
        staleNodes.push(nodeId);
      }
    }
    for (const nodeId of staleNodes) {
      this.removeNode(nodeId);
      removedNodes++;
    }

    for (const [id, edges] of this.forward) {
      const filtered = edges.filter(e => validNodeIds.has(e.targetId));
      removedEdges += edges.length - filtered.length;
      this.forward.set(id, filtered);
    }
    for (const [id, edges] of this.reverse) {
      const filtered = edges.filter(e => validNodeIds.has(e.sourceId));
      this.reverse.set(id, filtered);
    }

    return { removedEdges, removedNodes };
  }

  clear(): void {
    this.forward.clear();
    this.reverse.clear();
    this.nodes.clear();
  }

  getStats(): GraphStats {
    const edgeCount = this.getAllEdges().length;
    const nodeCount = this.nodes.size;
    const dist = new Map<GraphRelationship, number>();
    for (const rel of GRAPH_RELATIONSHIPS) dist.set(rel, 0);
    for (const edge of this.getAllEdges()) {
      dist.set(edge.relationship, (dist.get(edge.relationship) ?? 0) + 1);
    }

    return {
      nodeCount,
      edgeCount,
      avgEdgesPerNode: nodeCount > 0 ? Math.round((edgeCount / nodeCount) * 100) / 100 : 0,
      relationshipDistribution: Array.from(dist.entries())
        .map(([relationship, count]) => ({ relationship, count }))
        .filter(d => d.count > 0)
        .sort((a, b) => b.count - a.count),
    };
  }

  private wouldCreateCycle(from: string, to: string): boolean {
    const visited = new Set<string>();
    const queue = [from];
    visited.add(from);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const edges = this.forward.get(current);
      if (!edges) continue;
      for (const edge of edges) {
        if (edge.targetId === to) return true;
        if (!visited.has(edge.targetId)) {
          visited.add(edge.targetId);
          queue.push(edge.targetId);
        }
      }
    }
    return false;
  }

  toJSON(): { nodes: string[]; edges: GraphEdge[]; config: GraphConfig } {
    return {
      nodes: this.getAllNodes(),
      edges: this.getAllEdges(),
      config: { ...this.config },
    };
  }

  fromJSON(data: { nodes: string[]; edges: GraphEdge[]; config?: Partial<GraphConfig> }): void {
    this.clear();
    if (data.config) {
      this.config = { ...DEFAULT_GRAPH_CONFIG, ...data.config };
    }
    for (const nodeId of data.nodes) {
      this.nodes.add(nodeId);
    }
    for (const nodeId of this.nodes) {
      this.forward.set(nodeId, []);
      this.reverse.set(nodeId, []);
    }
    for (const edge of data.edges) {
      if (this.nodes.has(edge.sourceId) && this.nodes.has(edge.targetId) && edge.sourceId !== edge.targetId) {
        this.forward.get(edge.sourceId)!.push({ ...edge });
        this.reverse.get(edge.targetId)!.push({ ...edge });
      }
    }
  }
}
