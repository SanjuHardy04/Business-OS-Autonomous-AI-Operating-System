import { relative } from 'path';
import { logger } from '../../observability/logger';
import {
  EMPTY_GRAPH_INDEX, makeNodeId, makeEdgeId,
  type GraphIndex, type GraphNode, type GraphEdge,
} from './types';
import type { ParseResult, ParsedEntity, ParsedImport, ParsedExport } from './parser';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('graphify-builder', `[${ts}] [${level}] ${msg}${extraStr}`);
}

function getModuleName(filePath: string, projectRoot: string): string {
  return relative(projectRoot, filePath).replace(/\\/g, '/');
}

function importToModuleName(imp: ParsedImport, currentFile: string): string {
  const src = imp.source;
  if (src.startsWith('.')) {
    const dir = currentFile.substring(0, currentFile.lastIndexOf('/'));
    const resolved = resolveRelativePath(dir, src);
    return resolved;
  }
  return src;
}

function resolveRelativePath(dir: string, relativePath: string): string {
  const parts = dir.split('/');
  const relParts = relativePath.split('/');
  for (const p of relParts) {
    if (p === '.' || p === '') continue;
    if (p === '..') parts.pop();
    else parts.push(p);
  }
  return parts.join('/');
}

function addToIndex(index: GraphIndex, key: string, value: string, map: keyof GraphIndex): void {
  const record = index[map] as Record<string, string[]>;
  if (!record[key]) record[key] = [];
  if (!record[key].includes(value)) record[key].push(value);
}

export function buildGraph(
  parseResults: ParseResult[],
  projectRoot: string,
): GraphIndex {
  const index: GraphIndex = {
    nodes: {},
    edges: {},
    byType: {},
    byFile: {},
    byName: {},
    forwardEdges: {},
    reverseEdges: {},
    lastIndexedAt: new Date().toISOString(),
    fileCount: 0,
    entityCount: 0,
  };

  const fileModuleIds = new Map<string, string>();
  const nameToNodeIds = new Map<string, string[]>();
  const entityNodes: GraphNode[] = [];

  for (const result of parseResults) {
    const moduleName = getModuleName(result.filePath, projectRoot);
    const moduleNode: GraphNode = {
      id: makeNodeId('module', moduleName, moduleName),
      type: 'module',
      name: moduleName,
      filePath: result.filePath,
      lineStart: 1,
      lineEnd: 100000,
      exported: false,
      defaultExport: false,
      metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
    };

    index.nodes[moduleNode.id] = moduleNode;
    fileModuleIds.set(result.filePath, moduleNode.id);
    addToIndex(index, 'module', moduleNode.id, 'byType');
    addToIndex(index, moduleName, moduleNode.id, 'byName');
    index.fileCount++;
  }

  for (const result of parseResults) {
    const moduleName = getModuleName(result.filePath, projectRoot);
    const moduleId = fileModuleIds.get(result.filePath);

    if (!moduleId) {
      log('ERROR', `No module ID for ${result.filePath}`);
      continue;
    }

    for (const entity of result.entities) {
      const nodeId = makeNodeId(entity.type, entity.name, entity.name);
      const node: GraphNode = {
        id: nodeId,
        type: entity.type,
        name: entity.name,
        filePath: result.filePath,
        lineStart: entity.lineStart,
        lineEnd: entity.lineEnd,
        exported: entity.exported,
        defaultExport: entity.defaultExport,
        metadata: { ...entity.metadata },
      };

      if (index.nodes[nodeId]) {
        log('WARN', `Duplicate node: ${nodeId}`, { filePath: result.filePath });
        continue;
      }

      index.nodes[nodeId] = node;
      entityNodes.push(node);
      addToIndex(index, entity.type, nodeId, 'byType');
      addToIndex(index, moduleName, nodeId, 'byFile');
      addToIndex(index, entity.name.toLowerCase(), nodeId, 'byName');
      if (!nameToNodeIds.has(entity.name)) nameToNodeIds.set(entity.name, []);
      nameToNodeIds.get(entity.name)!.push(nodeId);
      index.entityCount++;

      const containsEdgeId = makeEdgeId(moduleId, nodeId, 'contains');
      const containsEdge: GraphEdge = {
        id: containsEdgeId,
        sourceId: moduleId,
        targetId: nodeId,
        relationship: 'contains',
        filePath: result.filePath,
      };
      index.edges[containsEdgeId] = containsEdge;
      addToIndex(index, moduleId, containsEdgeId, 'forwardEdges');
      addToIndex(index, nodeId, containsEdgeId, 'reverseEdges');

      if (entity.exported) {
        const exportsEdgeId = makeEdgeId(nodeId, moduleId, 'exports');
        const exportsEdge: GraphEdge = {
          id: exportsEdgeId,
          sourceId: nodeId,
          targetId: moduleId,
          relationship: 'exports',
          filePath: result.filePath,
        };
        index.edges[exportsEdgeId] = exportsEdge;
        addToIndex(index, nodeId, exportsEdgeId, 'forwardEdges');
        addToIndex(index, moduleId, exportsEdgeId, 'reverseEdges');
      }
    }

    for (const imp of result.imports) {
      const targetModule = importToModuleName(imp, moduleName);
      const depId = `dep-module-${targetModule.replace(/[/\\:]/g, '_').toLowerCase()}`;

      if (!index.nodes[depId]) {
        index.nodes[depId] = {
          id: depId,
          type: 'module',
          name: targetModule,
          filePath: imp.source,
          lineStart: 0,
          lineEnd: 0,
          exported: false,
          defaultExport: false,
          metadata: { methods: [], properties: [], typeParams: [], isAbstract: false, isAsync: false, enumMembers: [] },
        };
      }

      const edgeId = makeEdgeId(moduleId, depId, 'imports');
      if (!index.edges[edgeId]) {
        const edge: GraphEdge = {
          id: edgeId,
          sourceId: moduleId,
          targetId: depId,
          relationship: 'imports',
          filePath: result.filePath,
        };
        index.edges[edgeId] = edge;
        addToIndex(index, moduleId, edgeId, 'forwardEdges');
        addToIndex(index, depId, edgeId, 'reverseEdges');
      }
    }

    for (const exp of result.exports) {
      const localNodes = nameToNodeIds.get(exp.name) || [];
      for (const nodeId of localNodes) {
        const node = index.nodes[nodeId];
        if (node && node.filePath === result.filePath) {
          const edgeId = makeEdgeId(moduleId, nodeId, 'exports');
          if (!index.edges[edgeId]) {
            const edge: GraphEdge = {
              id: edgeId,
              sourceId: moduleId,
              targetId: nodeId,
              relationship: 'exports',
              filePath: result.filePath,
            };
            index.edges[edgeId] = edge;
            addToIndex(index, moduleId, edgeId, 'forwardEdges');
            addToIndex(index, nodeId, edgeId, 'reverseEdges');
          }
        }
      }
    }
  }

  return index;
}
