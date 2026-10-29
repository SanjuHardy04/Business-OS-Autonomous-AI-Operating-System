# Observability and Incident Rules

Every request, workflow, external action, approval, AI call, and failure receives a trace ID. Sensitive values are redacted before persistence.

## Record for every external action

- actor and initiating workflow
- target application and action type
- reason and policy decision
- approval ID and approver when required
- idempotency key
- input/output references with sensitive values redacted
- start/end time, outcome, retry count, and error classification

## Four signals

- **Logs:** structured JSON facts for diagnosis.
- **Metrics:** request failures, workflow retries, action counts, cost, latency, and connector freshness.
- **Traces:** one connected timeline across dashboard → API → workflow → connector.
- **Audit events:** append-only proof of consequential decisions and actions.

## Incident lifecycle

Detect → contain/kill switch → record → diagnose → fix → add regression test → verify recovery → document lesson.
