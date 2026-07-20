import { GraphStore } from './graph-store';
import { type GraphRelationship, type CompoundLearning, DEFAULT_GRAPH_CONFIG, type GraphConfig, type GraphEdge, createEdge } from './graph-types';
import type { CrossSessionLearningEngine, LearningItem } from '../advanced/cross-session-learning';

export interface TraverseOptions {
  maxDepth?: number;
  relationship?: GraphRelationship | GraphRelationship[];
  minWeight?: number;
}

export interface PathResult {
  path: string[];
  totalWeight: number;
}

export interface TraverseResult {
  nodes: string[];
  edges: GraphEdge[];
}

export class LearningGraph {
  private store: GraphStore;
  private engine: CrossSessionLearningEngine;
  private config: GraphConfig;

  constructor(engine: CrossSessionLearningEngine, config?: Partial<GraphConfig>) {
    this.engine = engine;
    this.config = { ...DEFAULT_GRAPH_CONFIG, ...config };
    this.store = new GraphStore(this.config);
  }

  getStore(): GraphStore {
    return this.store;
  }

  getConfig(): GraphConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<GraphConfig>): void {
    this.config = { ...this.config, ...partial };
  }

  addNode(learningId: string): boolean {
    const item = this.engine.getLearning(learningId);
    if (!item) {
      throw new Error(`Learning item '${learningId}' not found in engine`);
    }
    return this.store.addNode(learningId);
  }

  addEdge(sourceId: string, targetId: string, relationship: GraphRelationship, weight = 1): GraphEdge {
    return this.store.addEdge(sourceId, targetId, relationship, weight);
  }

  removeNode(learningId: string): boolean {
    return this.store.removeNode(learningId);
  }

  removeEdge(sourceId: string, targetId: string, relationship: GraphRelationship): boolean {
    return this.store.removeEdge(sourceId, targetId, relationship);
  }

  traverse(startId: string, options?: TraverseOptions): TraverseResult {
    if (!this.store.hasNode(startId)) {
      return { nodes: [], edges: [] };
    }

    const maxDepth = options?.maxDepth ?? this.config.maxTraversalDepth;
    const relationshipFilter = options?.relationship
      ? (Array.isArray(options.relationship) ? options.relationship : [options.relationship])
      : null;
    const minWeight = options?.minWeight ?? 0;

    const visited = new Set<string>();
    const visitedEdges = new Set<string>();
    const queue: { id: string; depth: number }[] = [{ id: startId, depth: 0 }];
    visited.add(startId);

    while (queue.length > 0) {
      const { id, depth } = queue.shift()!;
      if (depth >= maxDepth) continue;

      const edges = this.store.getForwardEdges(id);
      for (const edge of edges) {
        if (edge.weight < minWeight) continue;
        if (relationshipFilter && !relationshipFilter.includes(edge.relationship)) continue;
        if (visited.has(edge.targetId)) continue;

        visited.add(edge.targetId);
        visitedEdges.add(`${edge.sourceId}|${edge.targetId}|${edge.relationship}`);
        queue.push({ id: edge.targetId, depth: depth + 1 });
      }
    }

    return {
      nodes: Array.from(visited),
      edges: Array.from(this.store.getAllEdges()).filter(e =>
        visited.has(e.sourceId) && visited.has(e.targetId)
      ),
    };
  }

  shortestPath(startId: string, endId: string): PathResult | null {
    if (!this.store.hasNode(startId) || !this.store.hasNode(endId)) return null;
    if (startId === endId) return { path: [startId], totalWeight: 0 };

    const visited = new Set<string>();
    const parent = new Map<string, { id: string; edge: GraphEdge } | null>();
    const queue: string[] = [startId];
    visited.add(startId);
    parent.set(startId, null);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === endId) break;

      const edges = this.store.getForwardEdges(current);
      for (const edge of edges) {
        if (!visited.has(edge.targetId)) {
          visited.add(edge.targetId);
          parent.set(edge.targetId, { id: current, edge });
          queue.push(edge.targetId);
        }
      }
    }

    if (!parent.has(endId)) return null;

    const path: string[] = [];
    let totalWeight = 0;
    let current: string | null = endId;
    while (current !== null) {
      path.unshift(current);
      const p = parent.get(current);
      if (p) {
        totalWeight += p.edge.weight;
      }
      current = p ? p.id : null;
    }

    return { path, totalWeight };
  }

  weightedPath(startId: string, endId: string): PathResult | null {
    if (!this.store.hasNode(startId) || !this.store.hasNode(endId)) return null;
    if (startId === endId) return { path: [startId], totalWeight: 0 };

    const distances = new Map<string, number>();
    const previous = new Map<string, string | null>();
    const unvisited = new Set<string>();

    for (const nodeId of this.store.getAllNodes()) {
      distances.set(nodeId, Infinity);
      previous.set(nodeId, null);
      unvisited.add(nodeId);
    }
    distances.set(startId, 0);

    while (unvisited.size > 0) {
      let current: string | null = null;
      let minDist = Infinity;
      for (const nodeId of unvisited) {
        const d = distances.get(nodeId)!;
        if (d < minDist) {
          minDist = d;
          current = nodeId;
        }
      }
      if (current === null || current === endId) break;
      if (minDist === Infinity) break;

      unvisited.delete(current);

      const edges = this.store.getForwardEdges(current);
      for (const edge of edges) {
        if (!unvisited.has(edge.targetId)) continue;
        const edgeCost = 1 - edge.weight;
        const alt = distances.get(current)! + edgeCost;
        if (alt < (distances.get(edge.targetId) ?? Infinity)) {
          distances.set(edge.targetId, alt);
          previous.set(edge.targetId, current);
        }
      }
    }

    if (previous.get(endId) === null && startId !== endId) return null;

    const path: string[] = [];
    let totalWeight = 0;
    let current: string | null = endId;
    while (current !== null) {
      path.unshift(current);
      const prev = previous.get(current);
      if (prev) {
        const edges = this.store.getForwardEdges(prev);
        const match = edges.find(e => e.targetId === current);
        if (match) totalWeight += match.weight;
      }
      current = prev ?? null;
    }

    return { path, totalWeight };
  }

  getConflicts(nodeId: string): TraverseResult {
    if (!this.store.hasNode(nodeId)) {
      return { nodes: [], edges: [] };
    }
    const visited = new Set<string>();
    const edges: GraphEdge[] = [];
    const queue = [nodeId];
    visited.add(nodeId);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const allEdges = this.store.getEdges(current);
      for (const edge of allEdges) {
        if (edge.relationship !== 'contradicts') continue;
        const otherId = edge.sourceId === current ? edge.targetId : edge.sourceId;
        if (!visited.has(otherId)) {
          visited.add(otherId);
          edges.push(edge);
          queue.push(otherId);
        }
      }
    }

    visited.delete(nodeId);
    return { nodes: Array.from(visited), edges };
  }

  getLineage(nodeId: string): { ancestors: string[]; descendants: string[] } {
    const ancestors: string[] = [];
    const descendants: string[] = [];
    const lineageRels: GraphRelationship[] = ['derives_from', 'replaces'];

    const visitedAnc = new Set<string>();
    let queue = [nodeId];
    visitedAnc.add(nodeId);
    while (queue.length > 0) {
      const current = queue.shift()!;
      const edges = this.store.getReverseEdges(current);
      for (const edge of edges) {
        if (!lineageRels.includes(edge.relationship)) continue;
        if (!visitedAnc.has(edge.sourceId)) {
          visitedAnc.add(edge.sourceId);
          ancestors.push(edge.sourceId);
          queue.push(edge.sourceId);
        }
      }
    }

    const visitedDes = new Set<string>();
    queue = [nodeId];
    visitedDes.add(nodeId);
    while (queue.length > 0) {
      const current = queue.shift()!;
      const edges = this.store.getForwardEdges(current);
      for (const edge of edges) {
        if (!lineageRels.includes(edge.relationship)) continue;
        if (!visitedDes.has(edge.targetId)) {
          visitedDes.add(edge.targetId);
          descendants.push(edge.targetId);
          queue.push(edge.targetId);
        }
      }
    }

    return { ancestors, descendants };
  }

  getReinforcements(nodeId: string): TraverseResult {
    if (!this.store.hasNode(nodeId)) {
      return { nodes: [], edges: [] };
    }
    const visited = new Set<string>();
    const edges: GraphEdge[] = [];
    const queue = [nodeId];
    visited.add(nodeId);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const allEdges = this.store.getEdges(current);
      for (const edge of allEdges) {
        if (edge.relationship !== 'reinforces') continue;
        const otherId = edge.sourceId === current ? edge.targetId : edge.sourceId;
        if (!visited.has(otherId)) {
          visited.add(otherId);
          edges.push(edge);
          queue.push(otherId);
        }
      }
    }

    visited.delete(nodeId);
    return { nodes: Array.from(visited), edges };
  }

  synthesizeCompound(nodeIds: string[]): CompoundLearning | null {
    if (nodeIds.length < this.config.minCompoundSources) return null;

    const learnings: LearningItem[] = [];
    for (const id of nodeIds) {
      const item = this.engine.getLearning(id);
      if (!item) return null;
      learnings.push(item);
    }

    const tagCounts = new Map<string, number>();
    for (const l of learnings) {
      for (const tag of l.tags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    const sharedTags = Array.from(tagCounts.entries())
      .filter(([, count]) => count >= Math.min(this.config.minCompoundTags, nodeIds.length))
      .map(([tag]) => tag);

    if (sharedTags.length < this.config.minCompoundTags) return null;

    const neighborSets = nodeIds.map(id => {
      const edges = this.store.getEdges(id);
      return new Set(edges.map(e => (e.sourceId === id ? e.targetId : e.sourceId)));
    });

    const neighborOverlap = new Set<string>();
    if (neighborSets.length > 0) {
      for (const neighbor of neighborSets[0]) {
        if (neighborSets.every(s => s.has(neighbor))) {
          neighborOverlap.add(neighbor);
        }
      }
    }

    const totalWeight = learnings.reduce((sum, l) => sum + l.successRate, 0);
    const avgWeight = learnings.length > 0 ? totalWeight / learnings.length : 0;

    if (avgWeight < this.config.minCompoundConfidence) return null;

    const tagStr = sharedTags.length > 0 ? sharedTags.join(', ') : 'general';
    const titles = learnings.map(l => l.title);
    const combinedContent = learnings.map(l => l.content).join('\n');

    return {
      sourceIds: [...nodeIds],
      title: `Compound: ${titles.join(' + ')}`,
      description: `Synthesized from ${learnings.length} related learnings (tags: ${tagStr})`,
      tags: sharedTags,
      content: combinedContent,
      confidence: Math.round(avgWeight * 100) / 100,
    };
  }

  autoSynthesizeCluster(nodeId: string): CompoundLearning | null {
    if (!this.store.hasNode(nodeId)) return null;
    const neighbors = this.store.getEdges(nodeId);
    const connectedIds = new Set<string>();
    connectedIds.add(nodeId);
    for (const edge of neighbors) {
      connectedIds.add(edge.sourceId);
      connectedIds.add(edge.targetId);
    }
    return this.synthesizeCompound(Array.from(connectedIds));
  }

  getLearningItems(nodeIds: string[]): LearningItem[] {
    return nodeIds
      .map(id => this.engine.getLearning(id))
      .filter((item): item is LearningItem => item !== undefined);
  }

  syncPrune(): { removedEdges: number; removedNodes: number } {
    const engineItems = this.engine.getStats();
    if (engineItems.totalLearnings === 0 && this.store.getAllNodes().length > 0) {
      this.store.clear();
      return { removedEdges: 0, removedNodes: 0 };
    }

    const allLearnings = this.engine.searchLearnings('', { limit: 10000 });
    const validIds = new Set(allLearnings.items.map(i => i.id));
    return this.store.pruneStaleEdges(validIds);
  }

  getStats() {
    return this.store.getStats();
  }

  exportGraph(): string {
    return JSON.stringify(this.store.toJSON());
  }

  importGraph(json: string): void {
    let data: { nodes: string[]; edges: GraphEdge[]; config?: Partial<GraphConfig> };
    try {
      data = JSON.parse(json);
    } catch {
      throw new Error('Invalid graph data format: not valid JSON');
    }

    if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
      throw new Error('Invalid graph data format: expected { nodes: string[], edges: object[] }');
    }

    for (const nodeId of data.nodes) {
      if (!this.engine.getLearning(nodeId)) {
        throw new Error(`Node '${nodeId}' not found in learning engine`);
      }
    }

    this.store.fromJSON(data);
  }
}
