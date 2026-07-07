# SESSION CONTEXT — Last Session State

> Updated at end of each session. Auto-loaded for continuity.

---

## SESSION: 2026-07-06 — Cross-Platform Dev Scripts + Output Cleanup

### What Happened

1. **Sandbox #15 ticked as done** — already built and committed (`588998a`). Backend: `server/sandbox/` (7 files: types, observations, hypothesis, runner, safety, cost, orchestrator) + `routes/sandbox.ts`. Frontend: `SandboxLab.tsx`, registered in App.tsx + Sidebar. Pipeline: Observe → Analyze → Hypothesis → Sandbox Test → Safety/Cost Validation → Approval → Rollout.

2. **Cross-platform dev scripts created** — `scripts/dev-all.cjs` (health-check launcher: starts server → polls HTTP 200 → starts Vite → shows summary panel) and `scripts/run-server.cjs` (auto-detects Bun on WSL vs tsx on Windows). Works on both Windows PowerShell and WSL from one `npm run dev:all` command.

3. **Server startup fixed for Bun 1.3 race** — `server/index.ts` wraps `Bun.serve()` in try/catch with retry, falls back to `@hono/node-server` on Windows. Uses `development: false` to disable file-watcher during startup. Zero ECONNREFUSED proxy errors.

4. **Output noise filtering** — `scripts/dev-all.cjs` suppresses 8 categories of noise line: duplicate accountability scores, "Batch calculation complete", "Skipped (exists)" seeds, "up to date" lines, "Already seeded". Both stdout and stderr filtered. Colored prefix tags (SERVER blue, VITE green). Welcome banner + summary panel.

5. **Summary panel readline conflict fixed** — `prefixProcess` now accepts optional `onLine` callback for Vite URL detection. Captures "ready in" + "Local:" URL across separate lines, shows summary panel once.

6. **Additional scripts** — `npm run dev:parallel` (concurrently-based), `npm run start` (production server). `.gitignore` cleaned (body.json, metadata.json, package-lock.json). Esbuild platform-specific packages removed from package.json.

### Git State
- **Branch:** main
- **Committed:** Sandbox #15 + dev scripts committed in prior session
- **Uncommitted:** `package.json` (script changes), `MISSING_FEATURES_TODO.md` (ticked #15), `.opencode/*` (memory updates)

### Key Decisions Made
- **Custom dev-all over concurrently** — health-check wait eliminates proxy errors; concurrently variant kept as `dev:parallel`
- **Static message over ANSI spinner** — spinner escape sequences break on Windows PowerShell
- **Shared node_modules** — Windows and WSL share D: drive; platform-specific binaries (esbuild, rollup) removed from package.json, auto-resolved by npm per-platform

### Remaining Work
- Summary panel `ready in` + `Local:` detection works but needs verification on next run
- 115 systems remain (next: #16 Hallucination Prevention, #64 MCP Server, #21 Kill Switch)
- FOUNDER_MASTER_KEY needs 32+ chars for Fortress mode

### Notes
- All sandbox files were already committed before this session — this session was dev infrastructure
- Boss fixed FOUNDER_MASTER_KEY during session (Fortress now ENABLED)
- No `npm install` was run during this session
