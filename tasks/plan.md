# Implementation Plan: S1 — Personal Agent Templates (PET)

## Overview

Build a portable agent template system (PET) that lets users export any running agent's full configuration as a single `.pet.json` file, and import/deploy it in seconds. PET bundles manifest + personality + tool policy + metadata into a portable, validated file format.

## Architecture Decisions

- **File format**: JSON (not YAML) — browser-downloadable, no parser dependency, standard across all tools
- **Storage location**: PET files are ephemeral (import/export in-memory, stored only if user saves to disk). No dedicated PET store needed — import feeds directly into `AgentConfigStore`
- **Export target**: Any agent from `AgentConfigStore` (not templates) — export the live config
- **Import target**: `AgentConfigStore.save()` + `buildAgent()` — same path as any new agent
- **Personality/Tool policy**: Inlined in PET by default (self-contained); referenced by ID if not customized
- **API prefix**: `/api/pet` matching the existing Hono route convention
- **CLI**: `aethos pet export <agentId>` and `aethos pet import <file.json>` matching existing `CliCommand` pattern

## Commands

- Build: `bun run build` (from project root)
- Test: `bun test` (in project root)
- Single test: `bun test server/agents/pet/__tests__/pet.test.ts`
- Dev: `bun run dev` (from project root)

## Project Structure (new files only)

```
server/agents/pet/
├── pet-types.ts          → Zod schema for PET format (PetSchema, PetMetadata, etc.)
├── pet-engine.ts         → PetEngine class (exportAgent, importPet, deployFromPet, validatePet)
└── __tests__/
    └── pet.test.ts       → Unit tests for format, engine, edge cases
server/routes/pet.ts      → Hono REST routes: GET /export/:agentId, POST /import, POST /deploy
cli/commands.ts           → Add `pet export` and `pet import` CLI commands (in registerAgentCommands)
```

## Task List

### Phase 1: Foundation

- [x] **Exploration complete** — all existing infrastructure analyzed (templates, manifests, blueprints, export/import patterns, CLI, routes)

- [ ] **Task 1: PET file format (pet-types.ts)**
  - **Acceptance**: Full Zod schema for `.pet.json` format covering manifest + personality + toolPolicy + metadata + version
  - **Verify**: `bun test server/agents/pet/__tests__/pet.test.ts --grep "schema|format|PetSchema"` — all pass
  - **Files**: `server/agents/pet/pet-types.ts`, `server/agents/pet/__tests__/pet.test.ts`

- [ ] **Task 2: PET engine (pet-engine.ts)**
  - **Acceptance**: PetEngine class with `exportAgent(agentId)`, `importPet(petData)`, `deployFromPet(petData, overrides?)`, `validatePet(petData)` — all working with error handling
  - **Verify**: `bun test server/agents/pet/__tests__/pet.test.ts --grep "engine|PetEngine"` — all pass
  - **Files**: `server/agents/pet/pet-engine.ts`, `server/agents/pet/__tests__/pet.test.ts`
  - **Dependencies**: Task 1

### Phase 2: API + CLI

- [ ] **Task 3: PET API routes (routes/pet.ts)**
  - **Acceptance**: `GET /api/pet/export/:agentId`, `POST /api/pet/import`, `POST /api/pet/deploy`, `GET /api/pet/validate` — all return proper JSON with error handling
  - **Verify**: `bun test server/routes/__tests__/pet.test.ts` or integration test — all pass
  - **Files**: `server/routes/pet.ts`, `server/index.ts` (mount route)
  - **Dependencies**: Task 2

- [ ] **Task 4: PET CLI commands**
  - **Acceptance**: `aethos pet export <agentId>` outputs JSON to stdout / file, `aethos pet import <path.json>` imports and creates agent
  - **Verify**: `bun test cli/__tests__/commands.test.ts --grep "pet"` — all pass
  - **Files**: `cli/commands.ts`
  - **Dependencies**: Task 2

### Checkpoint: S1 Complete
- [ ] All tests pass (100%, zero regressions)
- [ ] Export flow: AgentConfigStore → PET JSON file
- [ ] Import flow: PET JSON file → validate → AgentConfigStore.save() → buildAgent()
- [ ] API routes respond correctly at `/api/pet/*`
- [ ] CLI commands parse and execute correctly

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Circular dependency between PET and ManifestStore | Low | PET engine accepts `AgentManifest` objects directly; no circular import |
| Large personality/tool policy objects blow up PET size | Low | Inlined as JSON; PET is ephemeral (transit only), not stored long-term |
| Agent config changes after export but before import | Low | Import always creates a **new** agent (different ID) — no overwrite. User re-exports if stale. |

## Open Questions

- Should `pet export` write to stdout or to a file by default? → **Stdout by default, `--output` flag for file** (matching Unix convention)
- Should `pet import` accept a URL as well as a file path? → **V1: file path only. V2: URL**.
