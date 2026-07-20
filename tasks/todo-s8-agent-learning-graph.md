# S8 Agent Learning Graph — Task List

## Phase 1: Foundation

### Task 1: Graph types + Zod schemas
**Description:** Create `graph-types.ts` with `GraphRelationship` enum (6 types), `GraphEdge` interface, `GraphNodeRef` (wraps LearningItem ID + metadata), `CompoundLearning` type, `GraphConfig` for traversal limits. All Zod-validated.

**Acceptance criteria:**
- [ ] `GraphRelationship` enum: `derives_from`, `contradicts`, `generalizes`, `requires`, `replaces`, `reinforces`
- [ ] `GraphEdgeSchema` validates sourceId, targetId, relationship, weight (0-1), createdAt
- [ ] `GraphNodeRefSchema` validates learningId, addedAt, metadata
- [ ] `CompoundLearningSchema` for synthesized insights (sourceIds, title, tags, content)
- [ ] `GraphConfigSchema` with maxDepth (default 5), minCompoundWeight (default 0.5)
- [ ] All types exported from barrel

**Files:** `server/agents/learning-graph/graph-types.ts`
**Scope:** Small

### Task 2: Graph store
**Description:** Create `graph-store.ts` with in-memory adjacency list (`Map<string, GraphEdge[]>`). CRUD operations for nodes and edges with cycle detection, self-loop rejection, duplicate dedup.

**Acceptance criteria:**
- [ ] `addNode(learningId)` registers a node (no-op if exists)
- [ ] `addEdge(sourceId, targetId, relationship, weight?)` creates edge with cycle detection (DFS)
- [ ] Self-loops (source === target) are rejected with error
- [ ] Duplicate edges (same source+target+relationship) are rejected
- [ ] `removeNode(learningId)` cascade-deletes all edges to/from node
- [ ] `removeEdge(sourceId, targetId, relationship)` removes specific edge
- [ ] `getEdges(nodeId)` returns all edges (forward + reverse)
- [ ] `getForwardEdges(nodeId)` / `getReverseEdges(nodeId)` for directed queries
- [ ] `getAllNodes()` / `getAllEdges()` for export
- [ ] `pruneStaleEdges(validNodeIds)` removes edges to non-existent nodes
- [ ] `clear()` resets store

**Files:** `server/agents/learning-graph/graph-store.ts`
**Scope:** Medium

## Phase 2: Core Engine

### Task 3: Graph engine — traversal and path-finding
**Description:** Create `graph-engine.ts` with BFS traversal, shortest path, relationship-type queries. Engine holds a reference to both the graph store and the cross-session learning engine for content lookups.

**Acceptance criteria:**
- [ ] `traverse(startId, options?)` — BFS from start node, configurable depth, optional relationship filter
- [ ] `shortestPath(startId, endId)` — BFS unweighted; returns node IDs in path or null
- [ ] `weightedPath(startId, endId)` — Dijkstra using edge weight (inverted, higher weight = shorter distance)
- [ ] `getConflicts(nodeId)` — returns all nodes connected via `contradicts` edges (both directions)
- [ ] `getLineage(nodeId)` — returns chain following `derives_from` and `replaces` edges (ancestry)
- [ ] `getReinforcements(nodeId)` — returns nodes connected via `reinforces` edges
- [ ] All traversal uses iterative BFS/DFS (no recursion), respects depth limits
- [ ] Non-existent start node returns empty results gracefully

**Files:** `server/agents/learning-graph/graph-engine.ts`
**Scope:** Medium

### Task 4: Compound learning synthesis
**Description:** Add compound synthesis to the graph engine. Given multiple node IDs, find shared tags, neighbor overlap, and create a `CompoundLearning`.

**Acceptance criteria:**
- [ ] `synthesizeCompound(nodeIds)` — finds intersection of tags across all source nodes
- [ ] Finds overlap in neighbor sets (nodes connected to 2+ sources)
- [ ] Results in `CompoundLearning` with title, content, tags, confidence score
- [ ] Minimum threshold: 2 source nodes, 2 shared tags, avg weight > 0.5
- [ ] Below threshold returns null (not synthesized)
- [ ] `autoSynthesizeCluster(nodeId)` — finds neighbors of a node, attempts compound on cluster
- [ ] Compound result can be recorded back into `CrossSessionLearningEngine` as a new LearningItem

**Files:** `server/agents/learning-graph/graph-engine.ts`
**Scope:** Medium

### Task 5: Export/import and barrel integration
**Description:** Serialization of graph state (adjacency list → JSON), deserialization back, and integration with existing engine. Export to `learning-graph` index.

**Acceptance criteria:**
- [ ] `exportGraph()` returns JSON string of all nodes + edges + config
- [ ] `importGraph(json)` restores state, validates all node refs exist
- [ ] `importGraph` on invalid JSON throws clear error
- [ ] `importGraph` on mismatched node refs throws clear error
- [ ] `LearningGraph` class composes graph-store + graph-engine + ref to CrossSessionLearningEngine
- [ ] `LearningGraph` constructor accepts existing engine instance
- [ ] Barrel export in `server/agents/advanced/index.ts`
- [ ] `syncPrune()` — calls `pruneStaleEdges` using engine's current node IDs
- [ ] `getStats()` — returns node/edge counts, avg edges per node, relationship distribution

**Files:** `server/agents/learning-graph/graph-engine.ts`, `server/agents/advanced/index.ts`
**Scope:** Small

## Checkpoint: Engine Complete
- [ ] All graph engine + store tests pass
- [ ] Integration with CrossSessionLearningEngine works
- [ ] Export/import roundtrip verified

### Task 6: Comprehensive tests
**Description:** Full test suite covering normal operations, edge cases, error conditions, and integration.

**Acceptance criteria:**
- [ ] 10+ tests for graph store (add/remove nodes, add/remove edges, cycle rejection, self-loop rejection, dedup)
- [ ] 8+ tests for graph engine (traverse, shortestPath, weightedPath, getConflicts, getLineage)
- [ ] 4+ tests for compound synthesis (valid synthesis, below-threshold rejection, autoSynthesizeCluster)
- [ ] 4+ tests for export/import (roundtrip, invalid JSON, missing nodes)
- [ ] 4+ tests for edge cases (empty graph, non-existent nodes, max-depth enforcement, large graph stress)
- [ ] Integration test: LearningGraph wraps CrossSessionLearningEngine, records learning, adds edges, traverses
- [ ] Zero regressions in existing cross-session-learning tests

**Files:** `server/agents/learning-graph/__tests__/graph.test.ts`
**Scope:** Medium

## Checkpoint: Complete
- [ ] All 30+ tests pass
- [ ] Zero regressions in existing tests: `bun test server/ --cwd server`
- [ ] Typescript compiles clean: `npx tsc --noEmit --project server/tsconfig.json`
- [ ] Barrel exports synced
- [ ] STATE.md updated (S8: ✅ built)
