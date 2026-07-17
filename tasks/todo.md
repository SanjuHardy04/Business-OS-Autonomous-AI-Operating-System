# Todo: #77 Multi-modal Agent Support

## Phase 3: BUILD (TDD — red-green-refactor per task)

- [ ] **TASK 1: Install deps + Types + Config**
  - Acceptance: Zod schemas for ContentBlock, MultiModalConfig, ProcessRequest, ProcessResult. Config with model routing defaults.
  - Files: `server/agents/advanced/multimodal.ts`
  - Verify: `bun test`

- [ ] **TASK 2: Document Processor + Image Handler**
  - Acceptance: PDF/DOCX/TXT extraction, image validation + base64 MIME check
  - Files: `server/agents/advanced/multimodal.ts`
  - Verify: `bun test`

- [ ] **TASK 3: MultiModalEngine — Full Orchestrator**
  - Acceptance: MultiModalProcessor class with process(), analyze(), transcribe(), extract(), export/import, health, stats
  - Files: `server/agents/advanced/multimodal.ts`
  - Verify: `bun test`

- [ ] **TASK 4: Routes + Barrel Export + Route Mount**
  - Acceptance: 8 Hono endpoints at `/api/multimodal`, barrel export, route mount
  - Files: `server/routes/multimodal.ts`, `server/agents/index.ts`, `server/index.ts`
  - Verify: `bun test`
