# Current State — AethOS Rebuild

## Status

**Active phase:** Phase 0 — reset and engineering foundation.

The TypeScript/Bun/Hono implementation was retired from the active branch on 2026-10-29. Its recoverable snapshot is Git commit `4a42da0` on branch `recovery-pre-python-rebuild-snapshot`.

## What we are building

A private, self-hosted Business Operating System for the founder's own apps. It will first operate as a safe co-pilot:

1. Connect one approved app.
2. Read and synchronise real business data.
3. Produce a trustworthy daily founder briefing with evidence.
4. Suggest one useful action.
5. Require founder approval before any consequential action.
6. Record every decision, approval, action, error, and recovery in an auditable timeline.

It is **not** a public multi-tenant SaaS in v1, and it is **not** an unchecked autonomous CEO.

## Approved technology stack

| Area | Choice |
|---|---|
| API and business logic | Python + FastAPI |
| Database | PostgreSQL |
| Durable workflows/schedules | Temporal |
| Founder dashboard | Next.js + TypeScript |
| Local deployment | Docker Compose |
| Private access | Tailscale |
| Tracing and metrics | OpenTelemetry + Prometheus + Grafana |
| Logging | Structured JSON logs with trace IDs and redaction |
| Test tools | Pytest, integration containers, and Playwright |

## Build rules

- One vertical slice at a time; no parallel speculative subsystems.
- No fake metrics, demo fallbacks, or stubbed production behaviour.
- Every external action needs policy, approval state, audit event, idempotency key, trace ID, and error handling.
- Every completed task has automated tests, manual verification, observability, documentation, and an exit-evidence note.
- No destructive, customer-facing, financial, or contractual action may be autonomous in early phases.

## Canonical documents

- `docs/PRODUCT_GOAL.md`
- `docs/ARCHITECTURE.md`
- `docs/ROADMAP.md`
- `docs/WORK_TRACKER.md`
- `docs/TESTING_STRATEGY.md`
- `docs/OBSERVABILITY.md`
- `docs/EXIT_READINESS.md`
