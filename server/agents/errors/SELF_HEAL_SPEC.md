# Spec: #27 Self-Healing Tool Calls

## Objective
When a tool call fails, auto-retry with corrected parameters up to 3 times before escalating. Currently, tool errors are passively collected and fed back to the LLM as text with zero retry logic. This module adds error classification, parameter fixing, and retry orchestration.

## Approach
Follow the Detection → AutoFix → Recovery pattern from existing error modules.

### Detection (Error Classification)
- `classifyToolError(error: string): ToolErrorCategory` — classify error messages into categories:
  - **Transient** — `timeout`, `econnreset`, `etimedout`, `eagain`, `econnrefused`, `enotfound` (network blips, retryable)
  - **BadArgs** — `required`, `missing`, `invalid`, `expected`, `must be`, `unknown field`, `unexpected field` (parameter issues, fixable)
  - **Auth** — `unauthorized`, `forbidden`, `apikey`, `api key`, `invalid key`, `authentication`, `permission denied`, `access denied`, `403`, `401` (non-retryable)
  - **RateLimit** — `rate limit`, `too many requests`, `429`, `quota exceeded` (retryable with backoff)
  - **NotFound** — `not found`, `404`, `no such`, `does not exist` (non-retryable)
  - **Internal** — `internal server error`, `500`, `unexpected error` (retryable)
  - **Unknown** — anything unrecognized (retryable once)

### Auto-Fix (Parameter Correction)
- `fixToolArgs(args: Record<string, unknown>, error: string, tool?: ToolParamSchema): Record<string, unknown> | null` — attempt to fix arguments:
  1. **Missing required field** — if tool schema shows field is required, look for similarly named field in args
  2. **Wrong type** — coerce strings to numbers, numbers to strings, strings to booleans
  3. **Empty/null required values** — if null provided for required field, try default or skip
  4. **Unknown fields removed** — strip fields not in the tool's parameter schema
  5. Returns `null` if no fix is possible

### Recovery (Retry Orchestration)
- `selfHealToolCall(fn: () => Promise<ToolResult>, call: ToolCall, options?: SelfHealOptions): Promise<SelfHealResult>` — orchestrates retry:
  1. Execute tool call
  2. If success → return result
  3. If error → classify → if BadArgs → try to fix params → retry with fixed params
  4. If Transient/RateLimit/Internal → retry with backoff (reuse timeout.ts `executeWithTimeout`)
  5. Up to 3 attempts total before escalation
  6. Escalation returns the last error + which fixes were attempted

## Exports
- `classifyToolError(error: string): ToolErrorCategory`
- `ToolErrorCategory` enum: Transient, BadArgs, Auth, RateLimit, NotFound, Internal, Unknown
- `fixToolArgs(args: Record<string, unknown>, error: string, schema?: Record<string, unknown>): Record<string, unknown> | null`
- `selfHealToolCall(fn: () => Promise<ToolResult>, call: ToolCall, options?: SelfHealOptions): Promise<SelfHealResult>`
- `SelfHealResult` interface with: succeeded, result?, error?, attempts, fixes
- `SelfHealOptions` interface with: maxRetries, baseDelayMs

## Integration Note
This module provides the functions. Wiring into `agent-runtime.ts` (`run()` and `runStream()`) is a separate task after all P1-D error recovery modules are built.

## Success Criteria
- `classifyToolError` correctly identifies all 7 categories across diverse error messages
- `fixToolArgs` fixes:
  - Missing required fields (coerces from similarly-named fields)
  - Wrong types (string→number, number→string, string→boolean)
  - Empty/null required values (strips or provides sensible defaults)
  - Unknown fields not in schema (removes them)
- `selfHealToolCall` retries up to `maxRetries` times with:
  - Parameter fixes for BadArgs errors
  - Backoff for Transient/RateLimit/Internal errors
  - Immediate failure for Auth/NotFound errors
- Returns detailed `SelfHealResult` with fix history
- Module exported at `server/agents/errors/self-heal-tools.ts`
- Tests at `server/agents/errors/__tests__/self-heal-tools.test.ts`

## Boundaries
- **Always:** classify before retrying; never retry Auth/NotFound errors
- **Never:** mutate original tool call args object (defensive copy)
- **Default config:** maxRetries=3, baseDelayMs=500
