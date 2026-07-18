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

---

## P2 Learnings (2026-07-16)

8. **Provider health recovery must distinguish `degraded` from `unhealthy`.** A provider that returns from `unhealthy` first goes to `degraded`, then requires a *second* consecutive success to reach `healthy`. Track `consecutiveSuccesses` separately from `successfulChecks` (total). Do not reset the health state to `healthy` on the first success after an outage — that masks a flapping provider.

9. **Bun native test runs on Windows** without WSL. `bun test <path>` executes the suites directly. Use `bun server/index.ts` for the Hono server on `:3001`.

10. **Co-locate schemas with modules, export from barrel.** Each feature module (security/, routing/, manifests/, context/, errors/, subagent/, prompts/) exposes a barrel via its parent `index.ts`. New code should `import { X } from '@/agents/security'` not deep paths.

11. **Glob + exact-match routing tables.** Router (38) and permission (42) both use a `(exactMatch, globMatch, wildcard)` precedence. Reuse `globMatch()` pattern for any future allowlist/denylist.

---

## G9 Akari DM Learnings (2026-07-18)

12. **Expiry checks must use `>=` not `>`.** When `channelTtlMs` is 0, `expiresAt` and `nowMs()` can be the same millisecond. A `>` comparison considers the channel not expired. Use `>=` for all time-to-live comparisons to avoid off-by-one-ms race conditions.

13. **Zod `positive()` rejects 0.** `z.number().int().positive()` only accepts values > 0. For testing expired channels (ttl=0), use `.nonnegative()` instead. This allows legitimate 0 values while still rejecting negatives.

14. **Test timing for `since` filters.** When testing `getMessages(..., { since: timestamp })`, the timestamp precision means the message and the `since` value may share the same millisecond. A 50ms `setTimeout` between messages ensures reliable filtering. A 10ms gap is too tight on fast runtimes.
