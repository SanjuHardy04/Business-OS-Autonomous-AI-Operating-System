# AethOS — Private Business Operating System

AethOS is a self-hosted control centre for the founder's own businesses and apps. It starts as a safe co-pilot: it reads connected-app data, creates a trustworthy daily briefing, suggests actions, and requires explicit approval for anything that spends money, changes data, or communicates externally.

## Product rules

1. The founder owns the data, credentials, backups, and deployment.
2. No fabricated metrics, demo data, or pretend integrations in production screens.
3. Every external action has an actor, reason, approval state, trace ID, and audit record.
4. Autonomy is earned per workflow after measured, safe performance in dry-run and supervised modes.
5. One vertical slice is completed, tested, observed, and documented before the next begins.

## Approved stack

- Python + FastAPI API and workers
- PostgreSQL as the system of record
- Temporal for durable workflows and schedules
- Next.js + TypeScript founder dashboard
- Docker Compose for deployment; Tailscale for private access
- OpenTelemetry, Prometheus, Grafana, and structured JSON logs

Read [the product goal](docs/PRODUCT_GOAL.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), and [work tracker](docs/WORK_TRACKER.md) before adding code.
