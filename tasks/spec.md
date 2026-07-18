# Spec: G2 — Agent-Driven Generative UI

## Objective
Agents dynamically render interactive UI components (charts, forms, tables, buttons, cards, badges) at runtime. Agent returns a structured JSON UI schema — the engine validates it, stores it per session, and streams it to clients via SSE. A lightweight DOM renderer turns schemas into interactive HTML. No React dependency — follows the existing `StreamView` pattern.

**User story:** "An agent computes sales data and returns a bar chart + summary table + export button — all rendered as live UI, not just text."

## Tech Stack
- TypeScript 5 (existing)
- Zod (existing — `server/package.json`)
- Hono (existing — SSE via `ReadableStream`)
- Bun (`bun test` for unit tests, `vitest` for route tests)
- Vanilla DOM API for renderer (no React — matches `server/events/stream-view.ts` pattern)

## Commands
```
Build:    bun run build                    # (from server/)
Test:     bun test server/agents/advanced/__tests__/generative-ui*.test.ts
          bun test server/routes/__tests__/generative-ui*.test.ts
Lint:     npx tsc --noEmit                 # (from server/)
```

## Project Structure
```
server/agents/advanced/
├── generative-ui-types.ts       # Zod schemas + TS types for UI component schema language
├── generative-ui.ts             # GenerativeUiEngine — session management, schema storage, SSE stream
├── generative-ui-renderer.ts    # Vanilla DOM renderer — UiSchema → interactive HTML
└── __tests__/
    ├── generative-ui.test.ts    # Unit tests: schema validation, session lifecycle, engine ops
    └── generative-ui-renderer.test.ts  # Renderer tests: DOM output, event wiring, updates

server/routes/
├── generative-ui.ts             # Hono routes: SSE stream + CRUD for UI sessions
└── __tests__/
    └── generative-ui.test.ts    # Route tests: SSE stream, session CRUD, error cases

server/agents/index.ts           # Add barrel exports for GenUI
server/index.ts                  # Mount app.route('/api/generative-ui', generativeUiRoutes)
```

## UI Schema Language (Zod)

The schema language supports these component types with consistent shape `{ type, props, children?, key? }`:

| Component   | Props                                                       | Children |
|-------------|-------------------------------------------------------------|----------|
| `container` | `direction: row/col`, `gap`, `padding`, `wrap`             | yes      |
| `text`      | `content`, `variant: h1-h6/body/caption/label`, `align`    | no       |
| `button`    | `label`, `variant: primary/secondary/ghost/danger`, `action` | no      |
| `input`     | `type: text/number/select/checkbox/textarea`, `label`, `value`, `options`, `name` | no |
| `form`      | `title`, `fields: input[]`, `submitLabel`, `action`         | no       |
| `table`     | `columns: { key, label }[]`, `rows: Record<string,unknown>[]` | no     |
| `chart`     | `type: bar/line/pie`, `labels: string[]`, `datasets: { label, data, color }[]` | no |
| `card`      | `title`, `subtitle`, `variant: default/elevated/outlined`   | yes      |
| `list`      | `items: string[]`, `ordered: boolean`, `variant: bullet/number/plain` | no |
| `badge`     | `label`, `variant: info/success/warning/danger/neutral`     | no       |
| `progress`  | `value: 0-100`, `label`, `variant: primary/success/warning` | no       |
| `spinner`   | `size: sm/md/lg`, `label`                                   | no       |
| `divider`   | `variant: solid/dashed/dotted`                              | no       |
| `icon`      | `name`, `size: sm/md/lg`, `color`                           | no       |

**Style system** (optional on every component):
```ts
style?: {
  width?: string; height?: string;
  color?: string; bgColor?: string;
  fontSize?: string; fontWeight?: string;
  borderRadius?: string;
  border?: string;
  margin?: string; padding?: string;
  className?: string;
}
```

**Action system** (for buttons and forms):
```ts
action?: {
  type: 'emit' | 'navigate' | 'agent-request';
  payload: Record<string, unknown>;
}
```

## Code Style

Follow the existing Zod-first + class + singleton pattern from `server/agents/advanced/`:

```ts
import { z } from 'zod';
import { randomUUID } from 'crypto';

export const UiComponentSchema = z.object({
  type: z.enum(['container', 'text', 'button', /* ... */]),
  props: z.record(z.string(), z.unknown()),
  children: z.array(z.lazy(() => UiComponentSchema)).optional(),
  key: z.string().optional(),
});
export type UiComponent = z.infer<typeof UiComponentSchema>;

export class GenerativeUiEngine {
  constructor() { /* ... */ }
  createSession(agentId: string): UiSession { /* ... */ }
  render(sessionId: string, schema: UiComponent): UiSession { /* ... */ }
  stream(sessionId: string): ReadableStream { /* ... */ }
  getSession(sessionId: string): UiSession | undefined { /* ... */ }
  destroySession(sessionId: string): boolean { /* ... */ }
}
export const generativeUiEngine = new GenerativeUiEngine();
```

## Testing Strategy
- **Framework:** `bun:test` for unit (engine, renderer), `vitest` for route tests
- **Coverage:** Core engine (session lifecycle, render/stream/destroy), schema validation (reject invalid, accept valid, nested components), renderer (DOM output structure, event handler wiring, schema updates), routes (SSE connection, session CRUD, error 404)
- **Mocking:** No external deps need mocking — engine is in-memory
- **Location:** `__tests__/` next to source files

## Boundaries
- **Always:** Zod-validate every UI schema before storing; export class + singleton; named types; tests in `__tests__/`; `export default app` for routes; SSE via `ReadableStream`
- **Ask first:** Adding new component types beyond the 15 defined; changing the schema shape; introducing a frontend framework
- **Never:** Store agent conversation data in UI sessions (transient only); `eval()` for actions; mutate schema after validation

## Success Criteria
- [ ] All 15 component types defined in Zod + TypeScript
- [ ] `GenerativeUiEngine` creates/renders/streams/destroys UI sessions
- [ ] SSE endpoint streams UI schema updates to connected clients
- [ ] REST endpoints for session CRUD (create, get, list, delete)
- [ ] Vanilla DOM renderer turns schemas into interactive HTML with wired event handlers
- [ ] Renderer handles schema updates (full re-render on new schema push)
- [ ] 0 pre-existing test regressions
- [ ] Engine unit tests pass (session lifecycle, schema validation, stream management)
- [ ] Route tests pass (SSE, session CRUD, error handling)

## Open Questions
None — spec derived from G2 TODO description + existing codebase patterns.
