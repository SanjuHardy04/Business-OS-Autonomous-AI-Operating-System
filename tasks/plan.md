# Implementation Plan: G2 — Agent-Driven Generative UI

## Overview
Build a Generative UI system where agents return structured JSON UI schemas that are validated, stored per session, streamed via SSE, and rendered as interactive DOM elements. Follows existing patterns: Zod-first types, class + singleton engine, Hono routes, `StreamView`-style vanilla DOM renderer.

## Architecture Decisions
- **Zod-first schema language** — 15 component types (container, text, button, input, form, table, chart, card, list, badge, progress, spinner, divider, icon) with optional style + action systems
- **In-memory session storage** — UI sessions are transient (aligned with existing session manager pattern)
- **SSE over WebSocket** — Follows existing agent-health `/stream` SSE pattern; simpler client API with `EventSource`
- **Vanilla DOM renderer** — No framework dependency; matches existing `StreamView` pattern; mountable in any HTML page
- **Action system** — Buttons and forms emit events back to the agent via SSE; no `eval()` — actions described as `{ type: 'emit' | 'navigate' | 'agent-request', payload }`
- **Full re-render on update** — Simpler than diff-based; schemas are shallow enough that re-render is fast

## Task List

### Phase 1: Types + Engine
- [ ] Task 1: UI Schema Types (`server/agents/advanced/generative-ui-types.ts`)
  - Zod schemas for all 15 component types + Style props + Action system
  - UiSession, UiSessionStatus types
  - Exported interfaces for the engine
- [ ] Task 2: Generative UI Engine (`server/agents/advanced/generative-ui.ts`)
  - `GenerativeUiEngine` class: `createSession`, `render`, `stream`, `getSession`, `listSessions`, `destroySession`
  - SSE ReadableStream factory for session streaming
  - In-memory session map with lifecycle

### Checkpoint 1: Types + Engine
- [ ] All 15 component types defined and validated
- [ ] Engine creates/renders/streams/destroys sessions
- [ ] `bun test server/agents/advanced/__tests__/generative-ui.test.ts` passes

### Phase 2: Hono Routes
- [ ] Task 3: SSE + REST Endpoints (`server/routes/generative-ui.ts`)
  - `GET /api/generative-ui/sessions` — list sessions
  - `POST /api/generative-ui/sessions` — create session
  - `GET /api/generative-ui/sessions/:id` — get schema
  - `PUT /api/generative-ui/sessions/:id` — push schema update
  - `DELETE /api/generative-ui/sessions/:id` — destroy session
  - `GET /api/generative-ui/sessions/:id/stream` — SSE stream
- [ ] Task 4: Wire into server + barrel exports
  - `server/agents/index.ts` — add GenUI exports
  - `server/index.ts` — mount `app.route('/api/generative-ui', generativeUiRoutes)`

### Checkpoint 2: Routes
- [ ] All REST endpoints respond correctly
- [ ] SSE stream delivers schema updates
- [ ] Route tests pass with `vitest`

### Phase 3: DOM Renderer
- [ ] Task 5: Generative UI Renderer (`server/agents/advanced/generative-ui-renderer.ts`)
  - `GenerativeUiRenderer` class: `mount(root, schema)`, `update(schema)`, `destroy()`
  - Render functions for all 15 component types
  - Event handler wiring (button clicks, form submissions → action dispatch)
  - CSS-in-JS via injected stylesheet
- [ ] Task 6: Renderer tests (`server/agents/advanced/__tests__/generative-ui-renderer.test.ts`)
  - DOM output structure per component type
  - Event handler attachment
  - Schema update re-renders

### Checkpoint 3: Renderer
- [ ] All component types render correct DOM structure
- [ ] Event handlers wire up and dispatch actions
- [ ] Schema update replaces content correctly

### Phase 4: Verification
- [ ] Task 7: Full integration verification
  - Create session → push schema → SSE delivers → renderer renders → action dispatch cycle
  - 0 pre-existing regressions
  - Update `STATE.md` + `loop-run-log.md` + `AGENT_RUNTIME_BUILD_TODO.md`

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Complex chart rendering | Med | Start with simple bar/line text-based charts, enhance later |
| SSE client compatibility | Low | Standard `EventSource` API, polyfill note in docs |
| DOM renderer performance | Low | Full re-render is fine for shallow component trees (< 100 nodes) |
| No React/UI framework | Low | Deliberate — keeps bundle zero-dependency, matches StreamView |

## Open Questions
None — spec derived from G2 TODO + existing patterns.
