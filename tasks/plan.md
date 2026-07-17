# Implementation Plan: System #89 — CI/CD Pipeline

## Objective
Create a complete CI/CD pipeline for automated testing, building, and deploying the Business OS. Every PR gets lint + typecheck + test + build gates. Every push to main builds and pushes Docker image, deploys to staging for smoke tests, then rolls to production with rollback capability.

## Architecture Decisions
- **Test runner:** `bun test` (all existing tests use `bun:test`; installing Jest would be wasted complexity)
- **CI triggers:** `pull_request` for checks, `push main` for deploy
- **Docker build:** Uses existing `deploy/docker/agent.Dockerfile` — no changes needed to it
- **Node version:** `node:22-alpine` (matching existing Dockerfile). Pin with `.nvmrc`.
- **No ESLint/Prettier yet** — only `tsc --noEmit` lint (adding formatter is scope creep for this feature)

## Tasks

### Task 1: Add `"test"` + `"test:ci"` scripts to package.json
- Add `"test": "bun test"` and `"test:ci": "bun test --reporter=github"` scripts
- Verification: `bun test -- --help` shows help

### Task 2: Create `.nvmrc` for Node version pinning
- Content: `22` (matches `node:22-alpine` in Dockerfile)
- Verification: File exists with correct content

### Task 3: Create `.github/workflows/ci.yml`
- **Trigger:** `pull_request` + `push` to any branch (except main deploy is separate)
- **Jobs:**
  1. `lint` — `tsc --noEmit` (Node 22, bun install)
  2. `test` — `bun test` (split into two groups: server + deploy, rest for parallel)
  3. `build` — `npm run build` (Vite frontend build)
- **Matrix:** Node 22.x only (single version matches Dockerfile)
- **Timeout:** 15 minutes total
- Verification: Push to branch triggers all 3 jobs

### Task 4: Create `.github/workflows/deploy.yml`
- **Trigger:** `push` to `main` branch
- **Jobs:**
  1. `ci` — Same checks as ci.yml (lint + test + build)
  2. `docker-build` — Build Docker image, tag with commit SHA + `latest`, push to registry (placeholder)
  3. `staging-deploy` — Deploy to staging, run smoke test (`GET /health`)
  4. `production-rollout` — Manual approval gate, then deploy to production
- **Environments:** `staging` + `production` with protection rules
- Verification: Push to main triggers deployment pipeline

### Task 5: Create `scripts/deploy-smoke-test.sh` (optional)
- Simple script: curl health endpoint, check 200 + `status: "healthy"`
- Used by deploy workflow for staging verification
- Verification: `bash scripts/deploy-smoke-test.sh` prints success or failure

## Verification
- [ ] `bun test` runs from package.json
- [ ] CI workflow passes on PR
- [ ] Deploy workflow builds Docker image
- [ ] Smoke test validates health endpoint
- [ ] All tasks [x] in TODO
- [ ] BUILD_STATUS.md updated (P5: 4/18)
