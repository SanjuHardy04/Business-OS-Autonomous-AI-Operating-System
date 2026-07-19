import type { GraphIndex, GraphNode, GraphEdge } from './types';
import type { GraphQuery } from './types';

function findImportTargets(moduleId: string, index: GraphIndex): string[] {
  const edgeIds = index.forwardEdges[moduleId] || [];
  const targets: string[] = [];
  for (const eid of edgeIds) {
    const edge = index.edges[eid];
    if (edge && edge.relationship === 'imports') {
      targets.push(edge.targetId);
    }
  }
  return targets;
}

function findDependents(moduleId: string, index: GraphIndex): string[] {
  const edgeIds = index.reverseEdges[moduleId] || [];
  const sources: string[] = [];
  for (const eid of edgeIds) {
    const edge = index.edges[eid];
    if (edge && edge.relationship === 'imports') {
      sources.push(edge.sourceId);
    }
  }
  return sources;
}

export function queryDependencies(nodeId: string, index: GraphIndex): GraphNode[] {
  const node = index.nodes[nodeId];
  if (!node) return [];

  if (node.type === 'module') {
    return findImportTargets(nodeId, index)
      .map(id => index.nodes[id])
      .filter((n): n is GraphNode => n !== undefined);
  }

  const moduleNode = findContainingModule(nodeId, index);
  if (!moduleNode) return [];

  return findImportTargets(moduleNode.id, index)
    .map(id => index.nodes[id])
    .filter((n): n is GraphNode => n !== undefined);
}

export function queryDependents(nodeId: string, index: GraphIndex): GraphNode[] {
  const node = index.nodes[nodeId];
  if (!node) return [];

  if (node.type === 'module') {
    return findDependents(nodeId, index)
      .map(id => index.nodes[id])
      .filter((n): n is GraphNode => n !== undefined);
  }

  const moduleNode = findContainingModule(nodeId, index);
  if (!moduleNode) return [];

  return findDependents(moduleNode.id, index)
    .map(id => index.nodes[id])
    .filter((n): n is GraphNode => n !== undefined);
}

function findContainingModule(entityId: string, index: GraphIndex): GraphNode | null {
  const edgeIds = index.reverseEdges[entityId] || [];
  for (const eid of edgeIds) {
    const edge = index.edges[eid];
    if (edge && edge.relationship === 'contains') {
      const sourceNode = index.nodes[edge.sourceId];
      if (sourceNode && sourceNode.type === 'module') return sourceNode;
    }
  }
  return null;
}

export function querySearch(query: Partial<GraphQuery>, index: GraphIndex): GraphNode[] {
  let results = Object.values(index.nodes);

  if (query.name) {
    const lower = query.name.toLowerCase();
    results = results.filter(n => n.name.toLowerCase().includes(lower));
  }

  if (query.type) {
    results = results.filter(n => n.type === query.type);
  }

  if (query.file) {
    results = results.filter(n => n.filePath.toLowerCase().includes(query.file.toLowerCase()));
  }

  const max = query.maxResults ?? 20;
  return results.slice(0, max);
}

export function querySubgraph(
  nodeId: string,
  index: GraphIndex,
  depth: number = 2,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const visited = new Set<string>();
  const included = new Set<string>();
  const edgeIds = new Set<string>();
  const queue: Array<{ id: string; d: number }> = [{ id: nodeId, d: 0 }];
  visited.add(nodeId);
  included.add(nodeId);

  while (queue.length > 0) {
    const { id, d } = queue.shift()!;
    if (d >= depth) continue;

    const forwardIds = index.forwardEdges[id] || [];
    const reverseIds = index.reverseEdges[id] || [];

    for (const eid of [...forwardIds, ...reverseIds]) {
      const edge = index.edges[eid];
      if (!edge) continue;
      edgeIds.add(eid);

      const neighbor = edge.sourceId === id ? edge.targetId : edge.sourceId;
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        included.add(neighbor);
        queue.push({ id: neighbor, d: d + 1 });
      }
    }
  }

  return {
    nodes: Array.from(included).map(id => index.nodes[id]).filter((n): n is GraphNode => n !== undefined),
    edges: Array.from(edgeIds).map(id => index.edges[id]).filter((e): e is GraphEdge => e !== undefined),
  };
}

function withEdgeId(index: GraphIndex): GraphIndex & { edges: Record<string, GraphEdge & { id: string }> } {
  return index as GraphIndex & { edges: Record<string, GraphEdge & { id: string }> };
}
