# Todo: #85 Agent Shared Workspace

## Phase 3: BUILD (TDD — red-green-refactor per task)

- [ ] **TASK 1: Schemas + Engine**
  - Acceptance: Zod schemas (Workspace, WorkspaceFile, FileVersion, WorkspaceConfig, WorkspaceStats, WorkspaceHealth) + WorkspaceEngine with workspace CRUD, file CRUD, lock/unlock/forceUnlock, version history + revert, stats/health/export/import/clear.
  - Files: `server/agents/advanced/agent-workspace.ts`

- [ ] **TASK 2: Tests**
  - Acceptance: 40+ tests covering schema validation, workspace CRUD, file CRUD, lock/unlock/forceUnlock, version creation + revert, stats/health/export/import, singleton.
  - Files: `server/agents/advanced/__tests__/agent-workspace.test.ts`

- [ ] **TASK 3: Routes + Barrel Export + Route Mount**
  - Acceptance: Hono endpoints at `/api/agent-workspace`, barrel export in `server/agents/index.ts`, route mount in `server/index.ts`.
  - Files: `server/routes/agent-workspace.ts`, `server/agents/index.ts`, `server/index.ts`
