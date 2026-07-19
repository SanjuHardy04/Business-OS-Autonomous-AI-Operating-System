# S1: Personal Agent Templates (PET) — Task List

## Phase 1: Foundation
- [ ] Task 1: PET file format — `server/agents/pet/pet-types.ts`
  - **Acceptance**: Full Zod schema for `.pet.json` (PetSchema, PetMetadata, PetBundle)
  - **Verify**: `bun test server/agents/pet/__tests__/pet.test.ts --grep "schema|format|PetSchema"`
  - **Files**: `server/agents/pet/pet-types.ts`, `server/agents/pet/__tests__/pet.test.ts`

- [ ] Task 2: PET engine — `server/agents/pet/pet-engine.ts`
  - **Acceptance**: PetEngine class with exportAgent, importPet, deployFromPet, validatePet
  - **Verify**: `bun test server/agents/pet/__tests__/pet.test.ts --grep "engine|PetEngine"`
  - **Files**: `server/agents/pet/pet-engine.ts`, `server/agents/pet/__tests__/pet.test.ts`
  - **Dependencies**: Task 1

## Phase 2: API + CLI
- [ ] Task 3: PET API routes — `server/routes/pet.ts`
  - **Acceptance**: `GET /api/pet/export/:agentId`, `POST /api/pet/import`, `POST /api/pet/deploy`, `POST /api/pet/validate`
  - **Verify**: `bun test server/routes/__tests__/pet.test.ts` (or integration test)
  - **Files**: `server/routes/pet.ts`, `server/index.ts` (mount route)
  - **Dependencies**: Task 2

- [ ] Task 4: PET CLI commands — `cli/commands.ts`
  - **Acceptance**: `aethos pet export <agentId>` and `aethos pet import <path.json>`
  - **Verify**: `bun test cli/__tests__/commands.test.ts --grep "pet"`
  - **Files**: `cli/commands.ts`
  - **Dependencies**: Task 2

## Checkpoint: S1 Complete
- [ ] All tests pass (100%, zero regressions)
- [ ] Export flow: AgentConfigStore → PET JSON
- [ ] Import flow: PET JSON → validate → AgentConfigStore.save() → buildAgent()
- [ ] API routes respond correctly at `/api/pet/*`
- [ ] CLI commands parse and execute correctly
