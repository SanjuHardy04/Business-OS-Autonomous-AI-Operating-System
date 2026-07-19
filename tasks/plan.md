# Implementation Plan: S3 — Blueprints Catalog

## Overview

Build a curated catalog of one-command deployable agent blueprints. User types `aethos blueprint deploy customer-support-standard` and gets a fully deployed, running agent in seconds. The catalog wraps the existing BlueprintSystem (#53) + BlueprintMarketplace (#73) + Manifest system with a curated seed set, CLI subcommands, discovery API, and a deployment pipeline.

## Architecture Decisions

1. **Wraps existing systems, doesn't replace them** — BlueprintMarketplace already has publish/search/install. S3 adds a curated "standard" catalog layer on top with seeds + one-command deployment.
2. **Standard blueprints as in-memory seeds** — Pre-defined blueprint entries for common agent roles (customer-support, data-analyst, code-reviewer, meeting-scribe, etc.) shipped as a seed module.
3. **`aethos blueprint` subcommand group** — Uses existing CliCommand pattern but as a namespace: `blueprint list`, `blueprint search <q>`, `blueprint deploy <name>`, `blueprint recommend <task>`.
4. **Deploy pipeline** — CatalogEngine.deploy() creates a config from the blueprint manifest, saves it to AgentConfigStore, transitions lifecycle through 'onboard' → 'deploy', and returns the agentId.
5. **Co-located types and tests** — Follows existing pattern: types + engine in `server/agents/blueprint-catalog/`, routes in `server/routes/`, tests in `__tests__/`.

## Task List

### Phase 1: Foundation
- [ ] Task 1: `blueprint-catalog-types.ts` — CatalogEntry, CatalogQuery, DeployResult, BlueprintRecommendation schemas
- [ ] Task 2: `blueprint-catalog-seeds.ts` — 5-8 standard blueprint definitions (customer-support, data-analyst, code-reviewer, scheduler, meeting-scribe, monitor, researcher)
- [ ] Task 3: `blueprint-catalog-engine.ts` — CatalogEngine class with list/search/deploy/recommend/get methods

### Checkpoint: Foundation
- [ ] Engine unit tests pass, all schemas valid, seeds parse correctly

### Phase 2: API + CLI
- [ ] Task 4: `routes/blueprint-catalog.ts` — Hono routes (GET /list, GET /search, POST /deploy, GET /recommend)
- [ ] Task 5: `cli/commands.ts` — Add `blueprint` subcommands (list, search, deploy, recommend)

### Checkpoint: Integration
- [ ] Routes respond correctly at /api/blueprint-catalog/*
- [ ] CLI commands parse and execute correctly

### Phase 3: Verification
- [ ] Task 6: Engine tests — full coverage for all CatalogEngine methods
- [ ] Task 7: Route tests — full coverage for all endpoints

### Checkpoint: Complete
- [ ] All tests pass (100%, zero regressions)
- [ ] git diff shows no deletions
- [ ] Build tracking files updated

## Files Touched

| File | Action |
|------|--------|
| `server/agents/blueprint-catalog/blueprint-catalog-types.ts` | CREATE |
| `server/agents/blueprint-catalog/blueprint-catalog-seeds.ts` | CREATE |
| `server/agents/blueprint-catalog/blueprint-catalog-engine.ts` | CREATE |
| `server/agents/blueprint-catalog/__tests__/blueprint-catalog.test.ts` | CREATE |
| `server/routes/blueprint-catalog.ts` | CREATE |
| `server/routes/__tests__/blueprint-catalog.test.ts` | CREATE |
| `cli/commands.ts` | EDIT (add blueprint commands) |
| `server/index.ts` | EDIT (mount route) |
| `tasks/plan.md` | CREATE (this file) |
| `tasks/todo.md` | CREATE |
| `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` | EDIT (mark S3 done) |
| `memory/loops/loop-run-log.md` | EDIT (append entry) |
| `memory/loops/learnings.md` | EDIT (append learnings) |
| `memory/loops/STATE.md` | EDIT (update state) |

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Existing BlueprintMarketplace vs S3 catalog overlap | Med | Clear separation: S3 catalog = curated standard entries; Marketplace = user-published. Document distinction. |
| BlueprintSystem lifecycle transitions are complex | Low | Wrapping deploy() to handle onboard→deploy sequence safely. Handle edge cases (already deployed, invalid state). |
| Seeds may need updating as agent system evolves | Low | Seeds are just default configs — can be updated independently. No tight coupling. |

## Open Questions

1. Should catalog entries reference manifest files on disk or inline config? → Using inline config (simpler, self-contained, follows PET pattern).
2. How to handle blueprint versioning in the catalog? → Each entry has a version field; deploy uses latest by default.
