# Implementation Plan: S8 Agent Learning Graph

## Overview
Build a directed graph layer (`LearningGraph`) on top of the existing flat `CrossSessionLearningEngine`. The existing engine stores `LearningItem` objects in a `Map<string, LearningItem>` — rich content but no relational structure. The graph adds typed edges between learning items: reinforcement, contradiction, derivation, generalization, prerequisite, and replacement. This enables compound insights (combining multiple learnings), conflict detection, lineage tracking (who learned what from whom), and graph-based search traversal.

## Architecture

```
CrossSessionLearningEngine (flat storage — already built)
  │
  └── learning-graph/ (this build — graph layer)
        ├── graph-types.ts
        │     GraphNode, GraphEdge, GraphRelationship enum (6 types)
        │     GraphStore interface, CompoundLearning type
        │     All Zod-validated
        │
        ├── graph-store.ts
        │     In-memory adjacency list: Map<nodeId, Edge[]>
        │     CRUD: addNode, addEdge, removeNode, removeEdge, getNode, getEdges
        │     Cycle detection on addEdge (DFS from target back to source)
        │     Self-loop rejection, duplicate edge dedup
        │
        ├── graph-engine.ts
        │     Traverse BFS(startId, depth, relationship?)
        │     ShortestPath(startId, endId) — BFS unweighted, Dijkstra weighted
        │     GetConflicts(nodeId) — all contradicts edges
        │     GetLineage(nodeId) — derives_from/replaces chain
        │     SynthesizeCompound(nodeIds) — intersection of tags + neighbor overlap
        │     ExportGraph / ImportGraph — JSON serialization
        │
        └── __tests__/graph.test.ts
              Normal edges, cycles, self-loops, conflicts, lineage, compound,
              traversal depth, empty graph, missing nodes, export/import roundtrip
```

## Relationship Types

| Relationship | Meaning | Example |
|---|---|---|
| `derives_from` | B was learned from A (refinement) | "Use 3s timeout" derives_from "Handle timeouts" |
| `contradicts` | B contradicts A (conflict) | "Always use retry" contradicts "Never retry 401 errors" |
| `generalizes` | A is a general rule, B is specific case | "Validate all inputs" generalizes to "Sanitize SQL strings" |
| `requires` | B requires A as prerequisite | "Use MCP tools" requires "Configure MCP server" |
| `replaces` | B supersedes A (deprecation) | "Use axios v2" replaces "Use axios v1" |
| `reinforces` | B supports/confirms A | "429 backoff works" reinforces "Use exponential backoff" |

## Architecture Decisions

1. **Adjacency list over adjacency matrix** — Learning graphs are sparse (few edges per node). Map<string, Edge[]> is memory-efficient and supports fast BFS/DFS for traversal.

2. **Graph is a layer, not a replacement** — The `CrossSessionLearningEngine` remains the source of truth for learning content. The graph stores only edge metadata (IDs, relationship, weight). Node content is looked up from the engine on demand.

3. **Cycle detection on insert** — Every `addEdge` runs DFS from target to source. If a path exists, the edge is rejected. This prevents infinite traversal loops. O(V+E) per insert, acceptable for learning graph sizes (<10K nodes).

4. **Compound learning as synthetic node** — When `synthesizeCompound` runs, it creates a new entry in the engine AND adds edges from all source nodes with `derives_from` relationship. The compound node has category `'general'` and auto-generated tags from intersection logic.

5. **Weighted edges** — Each edge carries a `weight: number` (0.0–1.0) derived from the source learning's `successRate`. This allows weighted path-finding and confidence-propagation during traversal.

6. **Zod validation at every boundary** — All node/edge inputs validated before touching store. Follows existing codebase convention (see tunnel-types.ts, graphify types).

7. **No new deps** — Graph is pure TypeScript with Map/Set data structures. Continues project's zero-new-dep policy.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Cycle detection is O(V+E) per edge | Low — learning graphs are small | Reject edges that would create cycle; only check on insert, not on read |
| Memory grows unbounded | Low — each edge is ~150 bytes | `pruneStaleEdges()` mirrors engine's prune; edges to pruned nodes are auto-removed |
| Graph and engine fall out of sync | Medium — dangling node references | On `removeNode`, cascade-delete all edges to/from that node; on engine prune, sync graph |
| Compound synthesis produces low-value insights | Medium — noise | Minimum threshold: at least 2 source nodes, 2 shared tags, weight > 0.5 |
| Deep traversal causes stack overflow | Low — BFS is iterative (queue-based) | All traversal logic uses iterative BFS/DFS, not recursion |

## Open Questions
- Should compound learnings be auto-synthesized on a schedule or on-demand? (Current: on-demand via `synthesizeCompound(nodes)`)
- Should `contradicts` edges block auto-application of a learning? (Future concern — for now, just flag)
