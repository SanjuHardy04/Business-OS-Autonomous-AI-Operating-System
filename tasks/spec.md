# Spec: #23 — Task & Project Management (AI Kanban)

## Objective
AI-managed task engine for the ONE active product. AI generates tasks from incidents, customer feedback, roadmap items, and SOP triggers. Tracks what's in progress, blocked, next, done. Deadline management with priority scoring. Surfaces only what needs founder decision via a simple kanban board. AI assigns tasks to itself, founder handles approvals.

## Tech Stack
- Backend: TypeScript, Hono, Zod v4, JSONL file persistence
- Frontend: React, Tailwind CSS 4, lucide-react, motion (for animations)
- No drag-and-drop library — use simple click-to-move column transitions instead (avoids adding a dependency)

## Commands
- Build: `bun run build`
- Test: `bun test server/tasks/`
- Full test: `bun test`
- Type check: `bun run typecheck` or `tsc --noEmit`
- Dev: `bun run dev`

## Project Structure
```
server/tasks/
├── types.ts           — Task, Project, TaskStatus, Priority, TaskSource (Zod schemas)
├── engine.ts          — TaskEngine class (CRUD, JSONL persistence, AI generation, filter, stats)
├── routes.ts          — Hono routes (default export)
├── index.ts           — barrel exports + initTasks()/shutdownTasks()
└── __tests__/
    └── engine.test.ts — 25+ tests

src/
├── api/client.ts      — api.tasks namespace (15+ methods)
├── components/
│   └── TasksPage.tsx  — Main kanban board with columns, task list, detail view, AI gen panel
└── Sidebar.tsx        — Nav entry: { id: 'tasks', label: 'Task Manager', icon: Kanban }
App.tsx                — {activeView === 'tasks' && <ErrorBoundary><TasksPage /></ErrorBoundary>}
server/index.ts        — import, init, mount at /api/tasks, shutdown
```

## Code Style
- Named exports only. Default export for route files.
- Zod schemas at module boundaries (parse input, validate before persistence)
- JSONL for append-only data (history), JSON rewrite for mutable state
- `createHandler` + `validateBody` from `server/lib/BaseRouter.ts` for routes
- File-based singleton pattern: module-level `let engine: TaskEngine | null`, accessor functions

## Testing Strategy
- bun:test with describe/it/expect
- Tests co-located in `__tests__/` next to source
- Cover: CRUD, status transitions, filters, AI generation, error recovery, edge cases

## Boundaries
- Always: validate input with Zod, handle missing records gracefully, close file handles
- Ask first: adding new dependencies, changing store format
- Never: delete existing task data, mutate without validation, expose internal state

## Success Criteria
- [ ] TaskEngine supports CRUD + status transitions + filtering + stats
- [ ] AI generates tasks from free-text descriptions
- [ ] Priority scoring (numeric with configurable thresholds)
- [ ] Deadline management (overdue detection, sorting)
- [ ] 15+ Hono API endpoints
- [ ] Kanban UI with columns: Next Up, In Progress, Blocked, Done
- [ ] Task detail view with edit/delete
- [ ] Founder-only section for approval-required tasks
- [ ] 25+ passing tests, zero regressions
- [ ] All tracking files updated

## Open Questions
None — requirements are clear from the MISSING_FEATURES_TODO.md spec.
