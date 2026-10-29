# Roadmap

Only one phase may be in progress at a time. A phase is complete only when its acceptance criteria, tests, observability, and documentation are complete.

## Phase 0 — Reset and engineering foundation

- [ ] Create Python/Next.js repository structure and local Docker Compose profile.
- [ ] Add CI, formatting, linting, unit-test, integration-test, and secret-scanning gates.
- [ ] Define configuration, environment variables, data directory, and backup policy.
- [ ] Establish structured logs, trace IDs, error taxonomy, and incident register.

**Exit criterion:** a clean environment boots reproducibly and reports health without secrets.

## Phase 1 — Founder identity and audit kernel

- [ ] Founder authentication for private access.
- [ ] PostgreSQL migrations and an append-only audit-event model.
- [ ] Approval, policy, action, and error data models.
- [ ] Backup and restore proof using a disposable test database.

**Exit criterion:** an authenticated founder can create and inspect an auditable approval record.

## Phase 2 — One app, read-only truth

- [ ] App registration and encrypted credential reference.
- [ ] One real connector chosen by the founder.
- [ ] Signed webhook or scheduled read-only sync.
- [ ] Daily briefing API with source links and data freshness.
- [ ] Founder dashboard showing only real data.

**Exit criterion:** seven days of accurate, observed data sync for one app.

## Phase 3 — Approval-controlled action

- [ ] A single low-risk action proposal.
- [ ] Founder approve/reject flow with expiry and idempotency key.
- [ ] Dry-run and shadow modes.
- [ ] One approved real-world action with full trace and rollback plan.

**Exit criterion:** ten supervised actions without an unexplained error or missing audit event.

## Later phases

More connectors, scheduled workflows, AI recommendations, limited autonomy, additional departments, and exit-readiness automation are considered only after the previous phase produces real operational evidence.
