# Architecture

## System shape

```text
Connected app -> FastAPI connector -> PostgreSQL -> Temporal workflow
                                      |                 |
Founder dashboard <- Next.js API -----+---- audit/log ---+
```

## Technology decisions

| Layer | Decision | Reason |
|---|---|---|
| API and business logic | Python + FastAPI | Strong AI/integration ecosystem and clear validated APIs. |
| Source of truth | PostgreSQL | Durable transactions, queryable audit evidence, and simple backups. |
| Long-running work | Temporal | Retryable, observable workflows that survive process failures. |
| Founder UI | Next.js + TypeScript | Maintainable dashboard with a rich component ecosystem. |
| Deployment | Docker Compose | Correct complexity for one founder and one private installation. |
| Private access | Tailscale | No public dashboard exposure is required. |
| Observability | OpenTelemetry + Prometheus + Grafana | Correlates user actions, workflow runs, errors, cost, and health. |

## Boundaries

- The API validates every input and never directly trusts webhook payloads.
- Temporal orchestrates work; it does not contain business policy.
- PostgreSQL is the authoritative record; caches are disposable.
- AI providers are adapters behind one internal interface and receive the minimum context needed.
- Actions against external systems run through a policy and approval gate.
