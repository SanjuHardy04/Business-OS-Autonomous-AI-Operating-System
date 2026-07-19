# S3: Blueprints Catalog — Task List

## Phase 1: Foundation

### Task 1: Blueprint Catalog Types
**Description:** Create Zod schemas for the catalog system: CatalogEntry (name, description, category, tags, icon, version), CatalogQuery (search/filter params), DeployResult (agentId, status, warnings), BlueprintRecommendation (blueprintId, confidence, reason).
- **Acceptance:** All schemas parse correctly, valid Zod patterns, edge cases covered (empty strings, max lengths, optional fields)
- **Verify:** `bun test -- --grep "blueprint-catalog-types"` (or manual import check)
- **Files:** `server/agents/blueprint-catalog/blueprint-catalog-types.ts`

### Task 2: Blueprint Catalog Seeds
**Description:** Define 5-8 standard catalog blueprint entries covering common agent roles: customer-support-standard, data-analyst, code-reviewer, scheduler, meeting-scribe, monitor, researcher. Each seed contains a full BlueprintMarketplace-compatible config with manifest, tools, system prompt placeholders.
- **Acceptance:** Seeds array loads without errors, all entries validate against CatalogEntry schema
- **Verify:** Import seeds module, confirm length and required fields
- **Files:** `server/agents/blueprint-catalog/blueprint-catalog-seeds.ts`

### Task 3: Catalog Engine
**Description:** CatalogEngine class with methods: list(category?), search(query), get(name), deploy(name, opts?) → DeployResult, recommend(task description) → BlueprintRecommendation[]. Deploy wraps BlueprintSystem lifecycle (onboard→deploy) + AgentConfigStore save. Errors handled for: unknown blueprint, deploy failure, already-deployed.
- **Acceptance:** All 5 methods work correctly; deploy creates agent and transitions lifecycle; validation guards against invalid input
- **Verify:** `bun test -- --grep "CatalogEngine"`
- **Files:** `server/agents/blueprint-catalog/blueprint-catalog-engine.ts`, `server/agents/blueprint-catalog/__tests__/blueprint-catalog.test.ts`

### Checkpoint: Foundation
- [ ] `bun test -- --grep "blueprint-catalog"` — all pass
- [ ] Seeds parse correctly against CatalogEntry schema
- [ ] Engine methods return correct output shapes

## Phase 2: API + CLI

### Task 4: Catalog Routes
**Description:** 4 Hono endpoints: GET /api/blueprint-catalog (list), GET /api/blueprint-catalog/search?q= (search), POST /api/blueprint-catalog/deploy (deploy {name}), GET /api/blueprint-catalog/recommend?task= (recommend). Standard Hono patterns: Zod validation, try/catch error handling, JSON responses. Route tests for success + error cases.
- **Acceptance:** All 4 endpoints respond with correct status codes and body shapes; error cases return appropriate 400/404/500
- **Verify:** `bun test -- --grep "blueprint-catalog routes"`
- **Files:** `server/routes/blueprint-catalog.ts`, `server/routes/__tests__/blueprint-catalog.test.ts`, `server/index.ts` (mount route)

### Task 5: CLI Blueprint Commands
**Description:** Add 4 blueprint subcommands to cli/commands.ts: `blueprint list [--category]`, `blueprint search <query>`, `blueprint deploy <name>`, `blueprint recommend <task>`. Follow existing CliCommand pattern (name, description, usage, args, run). Register in registerAgentCommands().
- **Acceptance:** `aethos blueprint list` returns catalog entries; `aethos blueprint deploy customer-support-standard` deploys and returns agentId
- **Verify:** Manual CLI test or test runner
- **Files:** `cli/commands.ts`

### Checkpoint: Integration
- [ ] GET /api/blueprint-catalog returns seed blueprints
- [ ] POST /api/blueprint-catalog/deploy returns agentId on success
- [ ] CLI commands parse and execute with correct output

## Phase 3: Verification

### Task 6: Engine Tests
**Description:** Comprehensive test suite for CatalogEngine: list with category filter, search exact/partial, get existing/missing, deploy success/failure, recommend returns relevant blueprints. Test engine singleton import.
- **Acceptance:** 15+ test cases across all methods, edge cases, error paths
- **Verify:** `bun test -- --grep "CatalogEngine"` — 100% pass

### Task 7: Route Tests
**Description:** Comprehensive route tests: list endpoint, search with/without query, deploy with valid/invalid name, recommend returns ranked results. Error status codes verified.
- **Acceptance:** 10+ test cases across all endpoints
- **Verify:** `bun test -- --grep "blueprint-catalog routes"` — 100% pass

### Checkpoint: Complete
- [ ] All tests pass (engine + routes), zero regressions from existing tests
- [ ] git diff shows no deletions (verify with `git diff --stat`)
- [ ] Tracking files updated: TODO [x], STATE.md, loop-run-log.md, learnings.md
