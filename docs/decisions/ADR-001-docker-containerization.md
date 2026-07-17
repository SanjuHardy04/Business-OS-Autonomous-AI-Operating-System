# ADR-001: Docker Containerization — Multi-Stage Production Image

## Status
Accepted

## Date
2026-07-17

## Context
The Business OS project had no containerization. Environments were inconsistent — "works on my machine" was the norm. Developers ran the server via `bun run server/index.ts` (macOS/Linux) or `npx tsx server/index.ts` (Windows). There was no standard way to deploy, no health checking, no restart policy, and no consistent environment.

## Decision
Create a multi-stage Docker build with a single production image serving both backend (Hono) and frontend (Vite build). Use `node:22-alpine` as the base image for smallest possible production footprint.

Key choices:
- **Single image** for both frontend and backend (simpler than multi-container for MVP; split in #87 K8s)
- **Node.js runtime** in Docker (not Bun) — `node:22-alpine` is smaller, more stable in production, and tsx provides TypeScript support
- **Multi-stage build** — dev dependencies excluded from production image (~150MB vs ~1GB)
- **Health check** on `GET /health` via `wget` (built into Alpine, no extra deps)
- **Volume mount** for `~/.business-os` data persistence (container is stateless; data lives on host)
- **Restart policy** `unless-stopped` for resilience
- **`.env` file** for environment configuration (not hardcoded secrets)
- **`.dockerignore`** at project root to keep build context small

## Alternatives Considered

### Bun base image
- Pros: Matches local dev runtime, theoretically faster startup
- Cons: Larger image, less battle-tested in production Docker, `node:22-alpine` is the industry standard for Node apps
- Rejected: Standard Node image is safer for production

### Multi-container (frontend + backend + nginx)
- Pros: Each service independently scalable, nginx provides static serving + SSL termination
- Cons: Complexity overkill for MVP, adds nginx config maintenance, better done in #87 K8s
- Rejected: Single container is simpler for now; split when orchestrating with K8s

## Consequences
- `docker build -t aethos/business-os:latest -f deploy/docker/agent.Dockerfile .` produces a ~150MB production image
- `docker compose -f deploy/docker/docker-compose.yml up -d` starts the full stack locally
- Health endpoint `GET /health` added to server (uptime + timestamp)
- Data persists across container restarts via volume mount
- No changes to existing development workflow — Docker is additive
- Future: #87 K8s will split into multi-container with orchestration
