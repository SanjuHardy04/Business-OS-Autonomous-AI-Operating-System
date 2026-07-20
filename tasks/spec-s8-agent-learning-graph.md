# Spec: S8 Agent Learning Graph

## Objective
Add a directed graph layer over the existing flat `CrossSessionLearningEngine`, enabling agents to share, relate, and compound learned lessons. "Don't use jargon with new users" — one agent learns it, the graph propagates it to all agents. When two agents discover conflicting advice, the graph flags it. When three learnings together form a pattern, the graph synthesizes a compound insight.

User story: Agent Alpha learns "use exponential backoff for 429 errors" → edge `reinforces` connects to existing "retry failed API calls 3x" → graph traversal finds both for any agent searching "retry" → compound insight "implement exponential backoff retry with 3 attempts" is synthesized.

## Tech Stack
- Node.js 22+, Bun runtime
- TypeScript with Zod schemas for all input validation
- Existing `CrossSessionLearningEngine` as flat storage foundation
- In-memory adjacency list (Map-based directed graph)
- No new npm dependencies

## Commands
```
Build:      bun run build --cwd server
Test:       bun test server/agents/learning-graph/ --cwd server
Test all:   bun test server/ --cwd server
Dev:        bun dev --cwd server
Type check: npx tsc --noEmit --project server/tsconfig.json
```

## Project Structure
```
server/agents/learning-graph/
├── graph-types.ts           — Zod schemas + TS types (GraphNode, GraphEdge, GraphRelationship, CompoundLearning)
├── graph-store.ts           — In-memory adjacency list (Map<nodeId, Edge[]>) with node/edge CRUD
├── graph-engine.ts          — Traversal, path-finding, compound insight synthesis, inference
├── __tests__/
│   └── graph.test.ts        — Unit tests

server/agents/advanced/
└── index.ts                 — Barrel export add LearningGraph + types
```

## Code Style
```typescript
// Adjacency list store — Map-based, no classes, pure functions over state
const adjacency = new Map<string, GraphEdge[]>();
adjacency.set(nodeId, []);
edges.push({ source: nodeA, target: nodeB, relationship: 'reinforces', weight: 1.0 });

// Graph traversal — BFS with depth limit, returns deduplicated paths
function traverse(adjacency, startId, options): LearningItem[] { ... }

// Compound insight — intersection of tags + shared neighbors
function synthesizeCompound(learnings: LearningItem[]): CompoundLearning | null { ... }
```

## Testing Strategy
- Framework: Bun built-in test runner (`bun:test`)
- Location: `server/agents/learning-graph/__tests__/graph.test.ts`
- Coverage targets: engine 100%, store 90%, types auto-validated by Zod
- Test scenarios: normal edges, cycle detection, self-loops blocked, compound synthesis, path finding, large graph performance, empty graph, missing nodes, conflicting edges

## Boundaries
- **Always:** Validate with Zod at every input boundary, detect cycles on edge insert, prevent self-loops, deduplicate edges, log traversal operations
- **Ask first:** Adding npm dependencies, changing graph storage to persistent DB, introducing cross-engine RPC for graph sync
- **Never:** Store sensitive agent data in edge metadata, allow circular edges that could cause infinite traversal, bypass Zod validation

## Success Criteria
1. `GraphEngine` accepts graph nodes (wrapping existing LearningItem IDs) with typed edges
2. Edges support relationships: `derives_from`, `contradicts`, `generalizes`, `requires`, `replaces`, `reinforces`
3. Cycle detection rejects edges that would create a cycle
4. Self-loops (node → itself) are rejected
5. BFS traversal from a start node returns all reachable nodes up to configurable depth
6. Shortest path between any two nodes (by edge count or weighted by `successRate`)
7. `synthesizeCompound(nodes[])` creates a `CompoundLearning` from intersecting tags + neighbor overlap
8. `getConflicts(nodeId)` returns all nodes connected via `contradicts` edges
9. `getLineage(nodeId)` returns the chain of `derives_from` / `replaces` edges (ancestry)
10. `exportGraph()` / `importGraph()` for serialization alongside existing engine export
11. All tests pass, zero regressions in existing `cross-session-learning` tests
