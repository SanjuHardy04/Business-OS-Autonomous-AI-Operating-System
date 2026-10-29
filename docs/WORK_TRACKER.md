# Work Tracker

This file is the human-readable index. The database is the runtime source of truth; Git issues or task records are the engineering source of truth.

## Status rules

- `planned`: accepted but not started.
- `in_progress`: one active owner and a linked branch/PR.
- `blocked`: includes a written blocker and next decision needed.
- `verified`: acceptance criteria and evidence are complete.
- `released`: deployed to the founder's private environment.

## Required fields for every work item

| Field | Purpose |
|---|---|
| ID | Stable reference, never reused. |
| Outcome | User/business result, not a code activity. |
| Phase | Roadmap phase. |
| Risk | Low, medium, high, or irreversible. |
| Acceptance criteria | Measurable completion conditions. |
| Test evidence | Exact automated and manual checks. |
| Observability | Logs, metrics, trace, and alert required. |
| Decision link | Related architecture decision. |
| Exit evidence | How this proves product quality to a future buyer. |

## Initial backlog

| ID | Status | Outcome | Phase |
|---|---|---|---|
| BOS-001 | planned | Reproducible local development environment | 0 |
| BOS-002 | planned | Structured logs and trace correlation | 0 |
| BOS-003 | planned | Auditable founder approval record | 1 |
| BOS-004 | planned | First real read-only app sync | 2 |
| BOS-005 | planned | Daily briefing based on real data | 2 |
| BOS-006 | planned | One approval-controlled action | 3 |
