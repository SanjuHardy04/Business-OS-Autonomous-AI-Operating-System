# Spec: #24 Bad JSON Recovery

## Objective
Detect when an LLM returns malformed JSON (in tool calls or other structured responses), auto-fix common JSON issues programmatically, and if auto-fix fails, generate a corrective prompt that the runtime can send back to the LLM for a retry. Max 3 retry attempts before escalating.

## Tech Stack
- TypeScript (strict mode, no `any`)
- bun:test + vi.mock for testing
- No external dependencies (pure regex + string manipulation)

## Project Structure
```
server/agents/errors/
├── bad-json.ts         → Core module (exports listed below)
└── __tests__/
    └── bad-json.test.ts
```

## API Design

```typescript
// Detect all malformed JSON blocks in text (matched via ```tool_call or ```json fences)
export function detectBadJson(text: string): BadJsonBlock[]

// Attempt to auto-fix a malformed JSON string without an LLM call
export function autoFixJson(raw: string): AutoFixResult

// Build a corrective prompt to send back to the LLM asking for valid JSON
export function buildCorrectivePrompt(raw: string, errorMessage: string, attempt: number): string

// High-level: detect + auto-fix all bad JSON in text
export function recoverBadJson(text: string, options?: BadJsonRecoveryOptions): Promise<RecoveryResult>

// Check if a raw string is valid JSON
export function isValidJson(raw: string): boolean
```

## Auto-Fix Rules (in order applied)
1. **Strip code fences**: Remove ```json ... ``` or ```tool_call ... ``` wrappers
2. **Strip comments**: Remove `//` and `/* */` comments
3. **Fix unquoted keys**: `{key: value}` → `{"key": value}`
4. **Fix single quotes**: `{'key': 'value'}` → `{"key": "value"}`
5. **Strip trailing commas**: `[1,2,]` → `[1,2]`, `{"a":1,}` → `{"a":1}`
6. **Fix truncated JSON**: Auto-close unclosed brackets/braces (up to 3 levels deep)
7. **Strip trailing garbage**: Remove non-JSON text after the closing `}` or `]`

## Corrective Prompt Template
If auto-fix fails, return a prompt like:
```
The JSON you provided was malformed and could not be parsed.
Parse error: {error}
Your raw output was: {raw}
Please respond again with ONLY valid JSON. No markdown, no code fences.
```

## Testing Strategy
- Pure function unit tests (no mocking needed for most tests)
- 10+ test cases covering: valid JSON passes through, trailing commas, unquoted keys, single quotes, truncated JSON, comments, deeply nested fixes, all-fix-rules combined, auto-fix success vs failure, corrective prompt generation

## Boundaries
- **Always:** Detect all JSON blocks, attempt auto-fix before corrective prompt, cap retries at 3
- **Ask first:** If we need to modify the agent-runtime to actually wire in the recovery (Phase 2 integration)
- **Never:** Install external JSON-parsing libraries, modify existing runtime files without spec approval, add dependencies

## Success Criteria
- [ ] `detectBadJson` finds all malformed JSON blocks in sample text
- [ ] `autoFixJson` fixes trailing commas, unquoted keys, single quotes, truncated JSON, comments
- [ ] `autoFixJson` returns `success: false` for irretrievably broken JSON
- [ ] `buildCorrectivePrompt` produces a usable corrective prompt with attempt tracking
- [ ] `isValidJson` correctly identifies valid vs invalid JSON
- [ ] `recoverBadJson` returns fixed text with auto-fix on success, corrective prompt on failure
- [ ] 3-attempt cap enforced
- [ ] 100% test pass rate, zero regressions

## Open Questions
None. Spec is ready for approval.
