# G10 — Visual Business App Builder (NocoBase) — Task List

## Phase 1: Foundation — Engine Types + CRUD

- [ ] **Task 1: Define Zod schemas**
  - ColumnType (string/text/number/boolean/date/select/relation), TableColumnDef, TableDef, FormFieldDef, FormDef, ChartType (bar/line/pie/area/metric/table), ChartDef, WidgetDef, DashboardDef, AppDef, Create/Update request types, NocoBaseConfig
  - Acceptance: All schemas validate correctly, default config produces valid config, invalid data rejected
  - Verify: `bun test server/agents/advanced/__tests__/nocobase-builder.test.ts --grep "schema"`
  - Files: `server/agents/advanced/nocobase-builder.ts`

- [ ] **Task 2: NocoBaseBuilder CRUD engine**
  - Table CRUD (createTable, getTable, listTables, updateTable, deleteTable)
  - Form CRUD, Chart CRUD, Dashboard CRUD, Widget CRUD (add/remove/move/resize)
  - App CRUD (createApp, getApp, listApps, updateApp, deleteApp)
  - ID generation with prefix pattern
  - All operations validated against Zod schemas
  - Acceptance: Full CRUD for all 6 entity types
  - Verify: `bun test --grep "CRUD"`
  - Files: `server/agents/advanced/nocobase-builder.ts`

- [ ] **Task 3: Stats, health, export/import**
  - getStats(): total apps/tables/forms/charts/dashboards/widgets
  - getHealth(): components count, status
  - exportApp(id): full JSON export
  - importApp(data): full JSON import with ID reassignment
  - _reset() for testing
  - Acceptance: Export/import roundtrips successfully, stats track all entities
  - Verify: `bun test --grep "export|import|stats|health"`
  - Files: `server/agents/advanced/nocobase-builder.ts`

- [ ] **Task 4: Engine tests**
  - Schema validation (valid/invalid/edge cases)
  - CRUD operations (all 6 entities, create/list/get/update/delete)
  - Export/import roundtrip
  - Health + stats
  - Edge cases: duplicate names, missing app ID, empty lists, concurrent operations
  - Acceptance: 30+ tests, all passing
  - Verify: `bun test server/agents/advanced/__tests__/nocobase-builder.test.ts`

## ⏸ Checkpoint 1: Foundation Complete
- [ ] All engine tests pass
- [ ] Build succeeds (no LSP errors in engine)

## Phase 2: Auto-generation + Routes

- [ ] **Task 5: Auto-generation from description**
  - `generateFromDescription(description: string): AppDef`
  - Keyword detection (CRM, inventory, project management, HR, sales, support, custom)
  - Template mapping: predefined table/form/chart templates per domain
  - Creates full app with tables, forms, charts, dashboards in one call
  - Acceptance: "Build a CRM" generates app with contacts/leads tables, forms, charts, dashboard
  - Verify: `bun test --grep "generate|auto"`
  - Files: `server/agents/advanced/nocobase-builder.ts`

- [ ] **Task 6: Hono routes**
  - GET/POST /api/nocobase/apps (list/create)
  - GET/PUT/DELETE /api/nocobase/apps/:id
  - GET/POST /api/nocobase/apps/:id/tables (list/create table per app)
  - GET/PUT/DELETE /api/nocobase/apps/:id/tables/:tid
  - GET/POST /api/nocobase/apps/:id/forms
  - GET/PUT/DELETE /api/nocobase/apps/:id/forms/:fid
  - GET/POST /api/nocobase/apps/:id/charts
  - GET/PUT/DELETE /api/nocobase/apps/:id/charts/:cid
  - GET/POST /api/nocobase/apps/:id/dashboards
  - GET/PUT/DELETE /api/nocobase/apps/:id/dashboards/:did
  - POST /api/nocobase/apps/:id/dashboards/:did/widgets (add widget)
  - DELETE /api/nocobase/apps/:id/dashboards/:did/widgets/:wid (remove widget)
  - POST /api/nocobase/generate (auto-generate from description)
  - GET /api/nocobase/apps/:id/export (export app)
  - POST /api/nocobase/apps/import (import app)
  - GET/POST /api/nocobase/stats + /api/nocobase/health
  - Acceptance: 18 endpoints respond correctly
  - Verify: `bun test server/routes/__tests__/nocobase.test.ts`
  - Files: `server/routes/nocobase.ts`

- [ ] **Task 7: Wire-up (barrel + mount + index)**
  - server/agents/index.ts: export NocoBaseBuilder + nocobaseBuilder + types
  - server/index.ts: import + app.route('/api/nocobase', nocobaseRoutes)
  - Acceptance: Server starts, /api/nocobase/health returns 200
  - Verify: Manual check server output
  - Files: `server/agents/index.ts`, `server/index.ts`

- [ ] **Task 8: Route tests**
  - Test all 18 endpoints with valid/invalid payloads
  - Test 404 for missing resources
  - Test generate endpoint with various descriptions
  - Test export/import flow
  - Acceptance: 25+ route tests, all passing
  - Verify: `bun test server/routes/__tests__/nocobase.test.ts`
  - Files: `server/routes/__tests__/nocobase.test.ts`

## ⏸ Checkpoint 2: Backend Complete
- [ ] All engine tests pass
- [ ] All route tests pass
- [ ] Server starts without errors

## Phase 3: Frontend + Full Integration

- [ ] **Task 9: React AppBuilder page**
  - 3-tab layout: Apps list (view/manage apps), Builder (design canvas), Preview (run app)
  - Apps tab: list all apps, create new (with name + description), delete, select for editing
  - Builder tab: shows canvas + component palette
  - Preview tab: renders app in read-only mode
  - Acceptance: All 3 tabs render, apps list loads from API, create/delete works
  - Verify: Manual render check
  - Files: `src/components/AppBuilder.tsx`

- [ ] **Task 10: DnD Canvas + Palette + Property Panel**
  - Left panel: component palette (Table, Form, Chart, Text, Container, Button)
  - Center: grid-based canvas (widgets placed on grid cells)
  - Right panel: property editor for selected widget
  - Drag from palette to canvas to add component
  - Click widget to select, edit properties
  - Acceptance: Drag component, see it on canvas, edit properties, preview
  - Verify: Manual interaction check
  - Files: `src/components/AppBuilder.tsx`

- [ ] **Task 11: Integration wiring**
  - src/api/client.ts: 18 `api.nocobase.*` methods
  - src/components/Sidebar.tsx: nav item in INTELLIGENCE section
  - src/App.tsx: `activeView === 'app-builder'` with ErrorBoundary
  - Acceptance: Nav item visible, click opens builder, API calls succeed
  - Verify: `bun test --bundle` (if applicable)
  - Files: `src/api/client.ts`, `src/components/Sidebar.tsx`, `src/App.tsx`

- [ ] **Task 12: Error + empty + loading states**
  - Loading spinner on data fetch
  - Empty state: "No apps yet. Create your first app or ask an agent to generate one."
  - Error banner on API failure
  - Action feedback messages (3s auto-dismiss)
  - Acceptance: All states render correctly without crash
  - Verify: Manual check with mock error/empty scenarios
  - Files: `src/components/AppBuilder.tsx`

## ⏸ Checkpoint 3: Complete
- [ ] All tests pass (engine + routes)
- [ ] Frontend renders without errors
- [ ] All acceptance criteria met
- [ ] Sidebar nav works, view switches correctly
