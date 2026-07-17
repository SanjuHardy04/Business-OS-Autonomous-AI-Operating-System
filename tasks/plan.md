# Implementation Plan: #76 Agent Personality System

## Overview
Configurable personality traits per agent (formality, creativity, risk tolerance, verbosity) that influence system prompt generation. CEO-AI can be "formal, decisive, data-driven" while Marketing AI is "creative, enthusiastic, concise" — different agents, different feel.

## Architecture Decisions
- **4 numeric traits (0-1):** formality, creativity, risk_tolerance, verbosity — simple, composable, and machine-readable
- **Prompt influence via template rendering:** `buildPromptInfluence()` generates natural language system prompt fragments from trait values (e.g., formality=0.9 → "Use formal language. Avoid slang, contractions, and casual expressions.")
- **In-memory storage with JSON export/import:** follows the established pattern from health-score.ts and version-control.ts
- **Agent config integration:** personality profile ID stored in `AgentConfigSchema` as a new optional `personalityProfileId` field

## Task List

### Phase 1: Foundation
- [ ] **Task 1: Types & Schemas** — Define `PersonalityTraits` (4 traits, each 0-1), `PersonalityProfile` (id, name, description, traits, tags, timestamps), `PersonalityAssignment` (agentId, profileId), and engine config in Zod. Create engine class skeleton.
  - **Files:** `server/agents/advanced/personality.ts`
  - **Verify:** `bun test -- --grep "PersonalityTraits|PersonalityProfile"`

- [ ] **Task 2: Engine CRUD** — Implement `PersonalityEngine` class: createProfile, getProfile, listProfiles, updateProfile, deleteProfile, assignProfile, unassignProfile, getAgentProfile, listAssignments. Standard engine methods: getConfig, updateConfig, getHealth, getStats, exportData, importData.
  - **Files:** `server/agents/advanced/personality.ts`
  - **Verify:** `bun test -- --grep "createProfile|assignProfile"`

- [ ] **Task 3: Prompt Influence Engine** — `buildPromptInfluence(profileId)` generates system prompt text from trait values. Maps each trait to natural language instructions. Supports custom trait descriptions override. `renderAgentPrompt(agentId)` combines base system prompt + personality influence.
  - **Files:** `server/agents/advanced/personality.ts`
  - **Verify:** `bun test -- --grep "buildPromptInfluence|renderAgentPrompt"`

### Checkpoint: Foundation
- [ ] All engine tests pass
- [ ] TypeScript compiles without errors

### Phase 2: Routes & Integration
- [ ] **Task 4: Route File** — Hono routes at `/api/agent-personality`. Config, profile CRUD, assignments, render, health, stats, export/import. 15+ endpoints following agent-version pattern. Error handling with try/catch.
  - **Files:** `server/routes/agent-personality.ts`
  - **Verify:** `bun test -- --grep "AgentPersonality Routes"`

- [ ] **Task 5: Barrel Export + Route Mounting** — Re-export from `server/agents/index.ts`, mount route in `server/index.ts` at `/api/agent-personality`.
  - **Files:** `server/agents/index.ts`, `server/index.ts`
  - **Verify:** `bun test` (all existing tests still pass)

### Phase 3: Agent Config Integration
- [ ] **Task 6: Agent Config Integration** — Add optional `personalityProfileId` field to `AgentConfigSchema`. Wire `buildAgent()` to include personality influence in agent initialization. Integrate with existing prompt templates system.
  - **Files:** `server/agents/agent-config-types.ts`, `server/agents/agent-config-seeds.ts`
  - **Verify:** `bun test -- --grep "personalityProfileId"`

### Checkpoint: Complete
- [ ] All tests pass (engine + routes + integration)
- [ ] TypeScript builds clean
- [ ] Manual flow verified: create personality → assign to agent → render prompt → get agent prompt

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Trait values don't map intuitively to prompt text | Med | Use explicit label-description mapping with real examples |
| Personality system adds complexity to agent config | Low | Single optional field `personalityProfileId` in config |
| Personality influence is too subtle to notice | Med | Make prompt fragments distinctive; test with extreme values |

## Open Questions
- Should personality profiles be seedable (built-in defaults like "The Analyst", "The Marketer")? → Yes, add seed profiles.
