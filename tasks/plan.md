# Implementation Plan: K3 — Stagehand JS-Level Browser Control

## Overview
Build a `StagehandBrowser` tool that gives agents programmatic JavaScript DOM-level browser control — direct element querying, interaction, and content extraction via CDP/Playwright-style APIs. 10x faster than vision-based screenshot+click approaches.

## Architecture Decisions
- **Standalone class in `server/agents/tools/`** with a clean public API, not tied to any specific browser automation library at the type level
- **Implements the `Tool` interface** from `server/agents/types.ts` so agents can invoke it via `ToolRegistry`
- **Security first:** Every URL validated against SSRF Prevention (#32). Every output sanitized.
- **Session-based:** Each browser instance is a named session, isolated from others
- **3 core actions:** `navigate` (go to URL, wait for load), `query` (DOM select + extract text/attributes), `interact` (click, type, select, scroll)

## Task List

### Task 1: Core StagehandBrowser class
- `server/agents/tools/stagehand-browser.ts` — StagehandBrowser class
  - Session management (create/destroy/list)
  - `navigate(url, options?)` — Go to URL, wait for load/selector/networkIdle
  - `query(selector, options?)` — DOM query (single/multiple), extract text/attributes/HTML
  - `interact(action, selector, value?)` — click, type, select, scroll, hover
  - `extractText(selector?)` — Get page or element text content
  - `getTitle()` / `getUrl()` — Page metadata
  - `screenshot()` — Capture screenshot (base64)
  - `evaluate(jsCode)` — Execute arbitrary JS in page context
  - Security: URL validation via `validateUrl()` using SSRF patterns, content sanitization, navigation timeout
  - Error handling: navigation failures, element not found, timeout, invalid URL, browser errors

### Task 2: Tool wrapper for ToolRegistry integration
- Wraps StagehandBrowser as a Tool for the ToolRegistry
- Exports `createStagehandTool(stagehand)` factory
- Definition includes tool name, description, parameter schema
- Agents can call `stagehand_navigate`, `stagehand_query`, `stagehand_interact`, etc.

### Task 3: Test suite
- `server/agents/tools/__tests__/stagehand-browser.test.ts`
- Unit tests for: session CRUD, navigation (success + failure + timeout + invalid URL), DOM querying (single, multiple, not found, attribute extraction), interaction (click, type, select, edge cases), security (URL blocking, content sanitization), error handling (all error types)
- ~40+ tests covering best/worst/edge case scenarios

### Task 4: Barrel exports + integration
- `server/agents/tools/index.ts` — barrel export
- `server/agents/index.ts` — wire tools barrel
- Verify `bun run build` passes, no regressions

## Dependency Order
```
Task 1 (StagehandBrowser class)
  └── Task 2 (Tool wrapper)
        └── Task 3 (Tests)
              └── Task 4 (Barrel + integration)
```

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| No real browser in test env | Medium | Mock browser sessions; unit test the logic layer, not the browser layer |
| Security bypass via JS evaluation | High | Validate all URLs via SSRF guard; restrict `evaluate()` with allowlist |
| Element not found timing | Medium | Implicit wait + configurable timeout + retry logic |

## Open Questions
- None — spec is clear.
