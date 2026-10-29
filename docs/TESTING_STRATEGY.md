# Testing Strategy

## Rule

No feature is marked complete because it "looks right." It needs automated evidence, a manual real-world check, logs, and a documented failure path.

## Required layers

1. **Unit tests** — validation, policy, calculations, and state transitions.
2. **Integration tests** — FastAPI, PostgreSQL, Temporal, and connector boundaries in containers.
3. **Contract tests** — webhook/API payload validation and provider adapter behaviour.
4. **End-to-end tests** — founder dashboard, approval, action, and audit trail via Playwright.
5. **Sandbox tests** — test accounts or dry-run mode; never use a real customer as a test case.
6. **Failure drills** — duplicate webhook, provider outage, worker restart, malformed data, expired approval, and backup restore.
7. **Observed pilot** — begin with read-only, then shadow mode, then tiny irreversible limits.

## Release gate

- All relevant tests pass in CI.
- A database restore test passes.
- Error path and alert path are tested.
- No secret appears in logs or test output.
- A founder can explain what the feature does, how to stop it, and how to recover it.
