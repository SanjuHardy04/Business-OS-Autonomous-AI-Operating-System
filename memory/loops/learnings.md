# learnings.md — Captured Build Knowledge

> Appended after each completed feature. Read before starting the next feature.

---

## Initial State (2026-07-15)

Loop infrastructure created. No features built yet under the loop.
Previous builds (items #1-#6, #10) were built before the loop existed.

### Known Patterns (from existing codebase)

1. **Zod validation at boundaries** — All server input validated with Zod schemas. New features must follow this pattern.
2. **Named exports** — No default exports. Use named exports for all modules.
3. **Co-located types** — Types live near their usage, not in a global types.ts.
4. **Test convention** — Tests in `__tests__/` dir next to source, named `*.test.ts`.
5. **Route pattern** — Routes mounted in `server/routes/`, registered in main router.
6. **Error handling** — Every component handles: missing config, API failure, timeout, bad data, concurrent access.
7. **Infrastructure reuse** — CommBus, Memory, MCP, Policy, Events exist and should be wired, not re-created.
