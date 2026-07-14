# memory/ — Project Knowledge & State

> One folder. Every project knowledge file. Read this first in any session.

## Files

| File | What it contains |
|------|------------------|
| `PROJECT_MEMORY.md` | Full project context: tech stack, architecture, 38 agents, 156 systems, file map |
| `README.md` | **This file** — Post-build update rules |
| `plans/AGENT_RUNTIME_BUILD_TODO.md` | 🔥 Agent Runtime P0 active (#1-#6). Build this FIRST. |
| `plans/MONTH1_BUILD_PLAN.md` | Month 1 trial build plan — 25 systems + 1 app |
| `plans/ROADMAP_4MONTH.md` | 4-month battle plan with trial tracking |
| `plans/MISSING_FEATURES_TODO.md` | Master system tracker — 156 total, 32 built |

## After Every System Build — Update These 4 Files

| # | File | Action |
|---|------|--------|
| 1 | `MISSING_FEATURES_TODO.md` | `[ ]` → `[x]` + build date + test count |
| 2 | `MONTH1_BUILD_PLAN.md` | `[ ]` → `[x]` + bump progress counter |
| 3 | `../.opencode/BUILD_STATUS.md` | Add build entry + bump system count + phase |
| 4 | `loop-run-log.md` | Append 1-line row to table |

## After Bug Fixes — Update These 3 Files

| # | File | Action |
|---|------|--------|
| 1 | `../.opencode/BUILD_CHECKLIST.md` | Add new known bug pattern (if discovered) |
| 2 | `../docs/ops/bug-fixing-log.md` | Append bug entry |
| 3 | `../docs/ops/bug-fixing-todo.md` | Mark fixed bug `[ ]` → `[x]` |

## End of Session

| # | File | Action |
|---|------|--------|
| 1 | `../.opencode/SESSION_CONTEXT.md` | Update summary + next steps |
| 2 | `../docs/ops/everyday-project-testing-log.md` | Append test results (if tests were run) |

## Quick Ref — All State Files by Folder

```
memory/                      ← same folder
├── plans/
│   ├── AGENT_RUNTIME_BUILD_TODO.md  ← 🔥 ACTIVE BUILD
│   ├── MISSING_FEATURES_TODO.md     ← 🔴 every build
│   ├── MONTH1_BUILD_PLAN.md         ← 🔴 every build
│   └── ROADMAP_4MONTH.md            ← on phase shift
├── loop-run-log.md           ← 🔴 every build (end of session)
├── PROJECT_MEMORY.md         ← on architecture change
├── README.md                 ← this file
```

> **🔴 = Must update after every single build**
> **🟠 = Update when condition applies**
