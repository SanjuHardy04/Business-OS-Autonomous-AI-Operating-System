# ADR-004: CI/CD Pipeline

## Status
Accepted

## Date
2026-07-17

## Context
The Business OS had no automated testing or deployment pipeline. Code was deployed manually — no PR checks, no staging environment, no smoke tests, no rollback path. Changes to agent prompts, configurations, or business logic were pushed to production without validation.

Requirements:
- Run type checking, tests, and build on every PR
- Block merging when checks fail
- Build Docker images automatically on merge to main
- Deploy to staging first, verify with smoke tests, then promote to production
- Enable production rollback via tagged Docker images

## Decision
Build a 3-layer CI/CD pipeline using GitHub Actions:

**Layer 1: CI (every PR and push)**
- `TypeScript Check` — `tsc --noEmit` catches type errors
- `Tests` — `bun test` validates all behavior
- `Build` — `vite build` ensures frontend compiles
- Concurrency group with `cancel-in-progress: true` prevents wasted runs
- Each job has a 10-15 minute timeout to prevent hung CI

**Layer 2: Deploy (on push to main)**
- Job chain: CI → Docker Build → Staging → Production
- Docker images tagged with commit SHA + `latest` for traceability
- Staging environment with mandatory smoke test (5 retries, 5s delay)
- Production environment with manual approval gate via GitHub Environments
- Docker caching via `type=gha` for fast rebuilds
- Images pushed to GitHub Container Registry (GHCR)

**Layer 3: Smoke Testing (scripts/deploy-smoke-test.sh)**
- Accepts a health-check URL as argument
- Retries up to 10 times with 3s delay between attempts
- Only HTTP 200 is considered healthy
- `set -euo pipefail` for strict error handling
- Handles DNS failures, connection refused, timeouts, and 5xx errors

### Key Choices
- **Bun in CI** — matches local dev runtime, faster installs than npm
- **`bun install --frozen-lockfile`** — ensures reproducible builds, catches out-of-sync lockfile
- **Separate CI + Deploy workflows** — PR checks don't trigger deployments, main push triggers full pipeline
- **GitHub Container Registry** — no extra Docker registry setup, integrated with GitHub permissions
- **Placeholder deploy commands** — actual deployment targets (kubectl, ssh, etc.) will be filled when infrastructure is provisioned

## Alternatives Considered

### Single workflow for CI + Deploy
- Pros: One file to maintain
- Cons: Cannot independently configure triggers and permissions
- Rejected: Two workflows with clear separation of concerns

### npm instead of Bun
- Pros: Avoids bun dependency in CI
- Cons: Slower install, doesn't match local dev setup, `tsc` already works with `tsx` in Docker
- Rejected: Bun is the project standard — CI should match local dev

### External CI provider (CircleCI, GitLab CI)
- Pros: More features, matrix builds
- Cons: GitHub-native is simpler, no extra account needed, Actions ecosystem is mature
- Rejected: GitHub Actions is sufficient and zero-cost

## Consequences
- Every PR is blocked until all 3 CI jobs pass — no more broken merges
- Every push to main triggers a full deploy pipeline with staging validation
- Production deploy requires manual approval (GitHub Environments)
- Docker images are versioned by SHA — any previous commit can be rolled back
- `deploy-smoke-test.sh` provides a reusable script for any deployment target
- Actual deploy commands are TODO placeholders — provisioning the deployment target is a follow-up task

## Implementation
- **CI Workflow**: `.github/workflows/ci.yml`
- **Deploy Workflow**: `.github/workflows/deploy.yml`
- **Smoke Test Script**: `scripts/deploy-smoke-test.sh`
- **Supporting**: `.nvmrc` (Node 22), `package.json` (`test` + `test:ci` scripts)
