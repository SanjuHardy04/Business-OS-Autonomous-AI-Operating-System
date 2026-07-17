# Todo: #76 Agent Personality System

- [x] **Task 1: Types & Schemas**
  - Acceptance: `PersonalityTraits`, `PersonalityProfile`, `PersonalityAssignment`, engine config Zod schemas defined and exported
  - Verify: ✅ `bun test` — 32/32 pass
  - Files: `server/agents/advanced/personality.ts`

- [x] **Task 2: Engine CRUD**
  - Acceptance: Personality profiles can be created, read, updated, deleted. Profiles can be assigned to agents. Standard engine methods (getConfig, updateConfig, getHealth, getStats, exportData, importData) work.
  - Verify: ✅ `bun test` — 32/32 pass
  - Files: `server/agents/advanced/personality.ts`

- [x] **Task 3: Prompt Influence Engine**
  - Acceptance: `buildPromptInfluence(profileId)` generates natural language prompt text from trait values. `renderAgentPrompt(agentId)` combines base + personality.
  - Verify: ✅ `bun test` — 32/32 pass
  - Files: `server/agents/advanced/personality.ts`

### Checkpoint: Foundation ✅
- [x] All engine tests pass (32/32)
- [x] No TypeScript errors in engine file

- [x] **Task 4: Route File**
  - Acceptance: 25 Hono endpoints at `/api/agent-personality` covering config, profiles CRUD, assignments, render, health, stats, export/import
  - Verify: ✅ `bun test` — 59/59 pass
  - Files: `server/routes/agent-personality.ts`

- [x] **Task 5: Barrel Export + Route Mounting**
  - Acceptance: Personality engine re-exported from `server/agents/index.ts`, route mounted at `/api/agent-personality` in `server/index.ts`
  - Verify: ✅ `bun test` — 59/59 pass
  - Files: `server/agents/index.ts`, `server/index.ts`

- [x] **Task 6: Agent Config Integration**
  - Acceptance: `AgentConfigSchema` has optional `personalityProfileId`, 5 seed profiles created, auto-seeded at startup
  - Verify: ✅ `bun test` — 59/59 pass
  - Files: `server/agents/agent-config-types.ts`, `server/agents/agent-config-seeds.ts`, `server/agents/personality-seeds.ts`

### Checkpoint: Complete
- [ ] All tests pass
- [ ] TypeScript builds clean
