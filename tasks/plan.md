# Implementation Plan: #26 — DEVIL'S ADVOCATE SYSTEM (Co-founder Replacement)

## Overview
Before every significant decision, the AI argues AGAINST its own recommendation. Presents Option A (recommended) + Option B (alternative) + three strongest counter-arguments. Persists every decision to JSONL for audit. Replaces the missing co-founder who would challenge bad ideas.

## Architecture Decisions
- **6-file module pattern**: types.ts → prompts.ts → engine.ts → routes.ts → index.ts → __tests__/engine.test.ts → server/index.ts wiring
- **AI-powered via existing `generate()`** from `server/ai/router.ts` — no new AI deps
- **JSONL persistence**: one JSON line per decision. Append-only.
- **Short/boring bypass**: recommendations < 50 chars returned as-is (configurable) unless `forceAdvocate`
- **JSON parse retry**: if AI returns malformed JSON, retry once with stricter prompt; fail gracefully with error flag
- **Dual integration**: standalone API (`POST /api/devils-advocate`) + runtime export (`challenge()`) for agent-runtime.ts

## Task List

### Phase 1: Foundation — Types + Prompts
- [ ] Task 1: Types & Config — Zod schemas, enums, config defaults
- [ ] Task 2: System Prompts — DA system prompt, optional retry prompt

### Checkpoint: Foundation
- [ ] 5+ type-level tests pass, TS compiles clean

### Phase 2: Engine
- [ ] Task 3: Engine Core — AI orchestration, JSONL persistence, challenge() export, decision lifecycle

### Checkpoint: Engine
- [ ] 10+ engine tests pass (with mocked AI), TS compiles clean

### Phase 3: API + Server Wiring
- [ ] Task 4: Hono Routes — POST, GET /decisions, GET /decisions/:id, GET /stats
- [ ] Task 5: Server Integration — import in server/index.ts, init/shutdown, route mount

### Checkpoint: API
- [ ] 20+ tests pass (engine + routes), zero regressions across full suite, TS clean

### Phase 4: Polish
- [ ] Task 6: Edge Case Hardening — forceAdvocate flag, trivial bypass threshold config, retry fallback logging

### Checkpoint: Complete
- [ ] All acceptance criteria met
- [ ] 20+ tests passing, full suite zero regressions
- [ ] Ready for review

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| AI call latency (1-3s per DA) | Medium | Async call; trivial bypass for short decisions; configurable threshold |
| JSON parse failures on AI output | Medium | Retry once with stricter prompt; graceful fallback with error flag |
| AI costs from extra generate() call | Low | Only triggered on non-trivial recommendations; uses 'normal' task type (not expensive model) |
| Infinite recursion (DA challenging its own output) | Low | DA only runs on agent output, not on its own output |
