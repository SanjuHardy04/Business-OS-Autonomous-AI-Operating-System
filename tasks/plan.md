# Implementation Plan: G10 — Visual Business App Builder (NocoBase)

## Overview
No-code CRUD UI builder where agents auto-create data tables, forms, charts, and dashboards based on business requirements. Drag-and-drop interface builder for non-technical users. Agents can generate entire apps from natural language descriptions.

## Architecture Decisions

1. **Singleton engine pattern** — Follow existing Arena/G6 pattern: class + exported singleton (`NocoBaseBuilder` + `nocobaseBuilder`), in-memory Map stores
2. **Co-located Zod schemas** — All types defined alongside the engine, not in a global types file
3. **Hono REST routes** — 18 endpoints at `/api/nocobase/*`, route file follows existing patterns
4. **React page component** — Self-contained tab-based UI matching AgentArena.tsx pattern
5. **Frontend types import from server** — Direct type imports via `../../server/agents/advanced/nocobase-builder`
6. **Auto-generation via template mapping** — Description keywords map to predefined table/form/chart templates (no LLM call needed for MVP)
7. **Drag-and-drop via native HTML5 DnD** — No external library dependency for the MVP

## Task List

### Phase 1: Foundation — Engine Types + CRUD
- [x] Task 1: Define all Zod schemas (AppDef, TableDef, FormDef, ChartDef, DashboardDef, WidgetDef, ColumnType enum, etc.)
- [x] Task 2: Implement NocoBaseBuilder engine class with full CRUD for all entities
- [x] Task 3: Implement stats, health, export/import methods
- [x] Task 4: Write engine tests (types validation, CRUD operations, export/import, edge cases)

### Checkpoint: Foundation
- [x] Engine tests pass, build clean

### Phase 2: Auto-generation + Routes
- [x] Task 5: Implement `generateFromDescription()` with keyword-to-template mapping
- [x] Task 6: Create Hono route file with 18 endpoints at `/api/nocobase/*`
- [x] Task 7: Wire routes into server/index.ts + barrel exports in server/agents/index.ts
- [x] Task 8: Write route unit tests

### Checkpoint: Backend
- [x] All backend tests pass (engine + routes)

### Phase 3: Frontend + Full Integration
- [x] Task 9: Implement React AppBuilder page with tabs (Apps, Builder, Preview)
- [x] Task 10: Implement drag-and-drop canvas (component palette + grid layout + property panel)
- [x] Task 11: Wire sidebar nav + App.tsx route + API client methods
- [x] Task 12: Frontend validation + error states + empty states

### Checkpoint: Complete
- [x] All acceptance criteria met
- [x] All tests pass (zero regressions)
- [x] Frontend renders without errors

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| DnD implementation complexity | Medium | Use native HTML5 API, keep MVP simple (grid snap, no resize handles) |
| Too many endpoints to test | Low | Use parametrized tests, focus on CRUD patterns |
| Frontend-server type mismatch | Medium | Import types directly from server module |

## Files Touched

### New Files:
- `server/agents/advanced/nocobase-builder.ts` (~500 lines: types + engine)
- `server/routes/nocobase.ts` (~250 lines: 18 endpoints)
- `src/components/AppBuilder.tsx` (~450 lines: React component)
- `server/agents/advanced/__tests__/nocobase-builder.test.ts` (~250 lines: engine tests)
- `server/routes/__tests__/nocobase.test.ts` (~150 lines: route tests)

### Modified Files:
- `server/agents/index.ts` — barrel export
- `server/index.ts` — route mount
- `src/api/client.ts` — API methods
- `src/components/Sidebar.tsx` — nav item
- `src/App.tsx` — view registration
