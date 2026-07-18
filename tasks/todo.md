# Task List: G2 — Agent-Driven Generative UI

## Phase 1: Types + Engine

- [ ] Task 1: UI Schema Types (`server/agents/advanced/generative-ui-types.ts`)
  - Zod schemas for 15 component types: container, text, button, input, form, table, chart (bar/line/pie), card, list, badge, progress, spinner, divider, icon
  - Style props system (width, height, color, bgColor, fontSize, fontWeight, borderRadius, border, margin, padding, className)
  - Action system (type: emit/navigate/agent-request + payload)
  - UiSession schema (id, agentId, schema, status, createdAt, updatedAt)
  - UiSessionStatus enum (active, closed, error)
  - Acceptance: All schemas validate valid data and reject invalid
  - Verify: `bun test server/agents/advanced/__tests__/generative-ui.test.ts`
  - Files: `server/agents/advanced/generative-ui-types.ts`

- [ ] Task 2: Generative UI Engine (`server/agents/advanced/generative-ui.ts`)
  - `GenerativeUiEngine` class with: `createSession(agentId)`, `render(sessionId, schema)`, `getSession(sessionId)`, `listSessions()`, `destroySession(sessionId)`
  - `stream(sessionId)` — returns `ReadableStream` for SSE
  - In-memory `Map<string, UiSession>` storage
  - Session timeout/cleanup (auto-close after 5min inactivity)
  - Zod validation of schema on `render()`
  - Acceptance: Full session lifecycle (create → render → stream → destroy)
  - Verify: `bun test server/agents/advanced/__tests__/generative-ui.test.ts`
  - Files: `server/agents/advanced/generative-ui.ts`

### Checkpoint 1
- [ ] All 15 component types defined and validated
- [ ] Engine creates/renders/streams/destroys sessions
- [ ] All engine tests pass

## Phase 2: Hono Routes

- [ ] Task 3: SSE + REST Endpoints (`server/routes/generative-ui.ts`)
  - `GET /api/generative-ui/sessions` — list all sessions
  - `POST /api/generative-ui/sessions` — create session (body: `{ agentId: string }`)
  - `GET /api/generative-ui/sessions/:id` — get session detail with current schema
  - `PUT /api/generative-ui/sessions/:id` — push schema update (body: `UiComponent`)
  - `DELETE /api/generative-ui/sessions/:id` — destroy session
  - `GET /api/generative-ui/sessions/:id/stream` — SSE stream of schema updates
  - Error handling: 404 for unknown session, 400 for invalid schema, 409 for closed session
  - Acceptance: All endpoints respond correctly with proper status codes
  - Verify: `bun test server/routes/__tests__/generative-ui.test.ts`
  - Files: `server/routes/generative-ui.ts`

- [ ] Task 4: Wire into server + barrel exports
  - Add to `server/agents/index.ts`:
    - `export { GenerativeUiEngine, generativeUiEngine }` from types/engine
    - `export type { UiComponent, UiSession, ... }`
  - Add to `server/index.ts`:
    - `import generativeUiRoutes from './routes/generative-ui'`
    - `app.route('/api/generative-ui', generativeUiRoutes)`
  - Acceptance: Module resolves at import time, route accessible at `/api/generative-ui/*`
  - Verify: `npx tsc --noEmit` passes (excluding pre-existing errors)
  - Files: `server/agents/index.ts`, `server/index.ts`

### Checkpoint 2
- [ ] All REST endpoints respond correctly (200/201/400/404/409)
- [ ] SSE stream delivers schema updates to connected clients
- [ ] Route tests pass

## Phase 3: DOM Renderer

- [ ] Task 5: Generative UI Renderer (`server/agents/advanced/generative-ui-renderer.ts`)
  - `GenerativeUiRenderer` class: `mount(rootElement, schema?)`, `update(schema)`, `destroy()`
  - Render functions for all 15 component types creating correct DOM elements
  - Event handler wiring:
    - `button` → `onclick` dispatches `action.emit` or `action.navigate`
    - `form` → `onsubmit` collects field values, dispatches action with values
    - `input` → `onchange` for live value tracking
  - Injected stylesheet with base styles for all components (CSS-in-JS via `<style>` tag)
  - Accessibility: proper ARIA roles, labels on inputs, button roles
  - Acceptance: Each component type renders correct DOM; buttons wire click handlers; forms wire submit handlers
  - Verify: `bun test server/agents/advanced/__tests__/generative-ui-renderer.test.ts`
  - Files: `server/agents/advanced/generative-ui-renderer.ts`

- [ ] Task 6: Renderer tests (`server/agents/advanced/__tests__/generative-ui-renderer.test.ts`)
  - DOM structure assertions for each component type
  - Event handler attachment and dispatch verification
  - Schema update re-render (update changes content)
  - Edge cases: empty schema, deeply nested containers, missing optional props
  - Acceptance: All component types render correctly; events wire up; updates work
  - Verify: `bun test server/agents/advanced/__tests__/generative-ui-renderer.test.ts`
  - Files: `server/agents/advanced/__tests__/generative-ui-renderer.test.ts`

### Checkpoint 3
- [ ] All 15 component types render correct DOM
- [ ] Event handlers wire up and dispatch actions
- [ ] Schema update replaces content

## Phase 4: Verification + Finalize

- [ ] Task 7: Integration verification + state update
  - Run all engine tests: `bun test server/agents/advanced/__tests__/generative-ui.test.ts`
  - Run all renderer tests: `bun test server/agents/advanced/__tests__/generative-ui-renderer.test.ts`
  - Run all route tests: `bun test server/routes/__tests__/generative-ui.test.ts`
  - Verify 0 pre-existing regressions: `bun test`
  - Update `memory/loops/STATE.md` — mark G2 done, update P4 count
  - Update `memory/plans/AGENT_RUNTIME_BUILD_TODO.md` — mark G2 [x]
  - Update `memory/loops/loop-run-log.md` — append completion entry
  - Acceptance: All tests pass, state files updated, no regressions
  - Verify: Full test suite green
  - Files: multiple (state files)
