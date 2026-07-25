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

---

## M2 RTK Token Compression Learnings (2026-07-18)

15. **Config-gated cost-saving features default OFF.** Any feature that mutates prompts/context before they reach a provider (compression, truncation, rewriting) must be behind an explicit config flag that defaults to OFF. A bug in such a feature would silently degrade every LLM call. Wire it via a single `compressPromptIfEnabled(prompt, config)` guard at the provider call site; the AI router only invokes the transform when `config.compressionEnabled === true`.

16. **Whitespace normalization must preserve newlines.** Naive `/\s+/g -> ' '` collapses line breaks, destroying markdown/code structure and breaking downstream parsing. Strip only horizontal whitespace runs (tabs/multiple spaces) and leading/trailing per-line trim, never touch `\n`.

17. **Token estimators are approximations.** Use a cheap heuristic (`chars/4`) for stats display, but never let the estimator gate real behavior — gate on the config flag. Don't block compression on an estimated token threshold; let the strategy run and report savings.

18. **Route `importState` must be defensive.** When accepting arbitrary JSON for state restore (`POST /import`), wrap `JSON.parse` + schema parse in try/catch and return 400 with a clear message — never let a malformed payload crash the route or bubble an unhandled exception.
19. **FusionConfigSchema.providers must not use .min(1) with .default([]).** A default empty array fails a min(1) constraint on parse. Drop the min when default is empty; gate emptiness at runtime via fuseIfEnabled (returns null when providers.length === 0).
20. **Health error-rate denominator is totalContributions, not totalFusions.** A single fusion calls N providers; partial failures (1 of N) should register as a degraded (not healthy) signal. Compute lastErrorRate = totalErrors / totalContributions.
21. **Shared singletons leak state across test files.** The fusionEngine singleton is mutated by route-test beforeEach (updateConfig) and can contaminate engine-test 'defaults' assertions. Use a fresh 
ew FusionEngine() in tests that assert default config rather than reading the shared singleton.
22. **fuseIfEnabled returns a FusionResult, not a string.** Add a fuseAnswerIfEnabled wrapper that returns string|null for the router short-circuit, so the generate() gate stays clean without type casts.

23. **Unit economics derived fields must handle zero-division gracefully.** LTV when retention=0 falls back to revenuePerUser. Ad ROI when adSpend=0 returns 0. AI cost ratio when revenue=0 returns 0. Every derived field has a corresponding test for its zero-input edge case.

24. **Profitability score weights should bias toward LTV/CAC (30%) and gross margin (25%).** These are the strongest predictors of business health. Churn (20%), AI cost (15%), and ad ROI (10%) round out the composite. Weights must sum to 100%.

25. **Trend direction classification must handle the pure-increase and pure-decrease cases explicitly.** The edge case where all deltas are positive (negative=0) needs a special check before the ratio comparison, because `positive / Math.max(0, 1)` = `positive / 1` which can produce misleading ratios. Check `positive > 0 && negative === 0` first.

26. **aiCostRatio can exceed 100%.** AI infra costs can legitimately exceed revenue in early/growth stages. The Zod schema should not cap this at 100. The optimizer threshold check still works correctly because it flags >20% (a 200% ratio is definitely flagged).

27. **Mock.module in Bun doesn't intercept static imports loaded before the mock is defined.** Use dependency injection instead (constructor accepts deps.generate). This makes tests explicit about what's mocked and avoids module-scope ordering issues.

28. **AI-powered modules need JSON parse retry + graceful fallback.** The Devil's Advocate calls generate() for structured JSON output. If JSON parse fails on first attempt, retry once with a stricter prompt; if retry also fails, return original recommendation with an error flag instead of throwing. Never block the user's workflow because of an AI parse failure.

29. **Trivial bypass threshold prevents unnecessary AI costs.** Recommendations under 50 chars (configurable) skip the AI call entirely and return as-is. This prevents burning tokens on trivial decisions while forceAdvocate flag still allows override when needed.
