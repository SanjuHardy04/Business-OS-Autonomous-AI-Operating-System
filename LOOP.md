# LOOP.md — AethOS Loop Configuration

> Master configuration for ALL active loops in Business OS.
> Every loop must be registered here before running.

---

## 🟢 Active Loops

### 1. Daily Triage (L1 — Report Only)
| Field | Value |
|-------|-------|
| **Status** | ✅ Active |
| **Cadence** | On-demand via Boss command |
| **Pattern** | Report only — no auto-fix |
| **Skill** | `skills/loop-triage/SKILL.md` |
| **State** | `memory/MISSING_FEATURES_TODO.md`, `BUILD_STATUS.md`, `SESSION_CONTEXT.md` |
| **Run log** | `memory/loop-run-log.md` |
| **Week 1 rule** | L1 — Read state, report findings, never edit code |

### Command
```
Boss says: "Jarvis, run daily triage"
Jarvis: Read all state files → Classify systems → Report → Log to memory/loop-run-log.md
```

---

## 🟡 Planned Loops

### 2. CI Validation (L1 — Report Only)
| Field | Value |
|-------|-------|
| **Status** | ⬜ Pending — needs CI pipeline first |
| **Cadence** | On PR or push |
| **Pattern** | Run tests, lint, typecheck — report failures |
| **Prerequisite** | CI pipeline (GitHub Actions + test suite) |

### 3. Changelog Drafter (L1 — Draft Only)
| Field | Value |
|-------|-------|
| **Status** | ⬜ Pending — needs release cadence |
| **Cadence** | On release or milestone |
| **Pattern** | Read git log → Draft release notes → Human approves |

---

## 🔴 Safety Rules (ALL LOOPS)

### Attempt Caps
- Max 3 attempts per task. On 3rd failure → STOP → escalate to Boss.

### Path Denylist
- NEVER auto-edit: `.env`, `secrets/`, `credentials/`, `auth/`, `payments/`, `billing/`, `migrations/`, `k8s/production/`, `.terraform/`

### Kill Switch
- To pause ALL loops: Boss says "Kill all loops" or add label `loop-pause-all`
- Resume only after cleared by Boss

### Run Log
- Every loop run appends to `loop-run-log.md`
- Format: `| Date | Duration | Pattern | Items | Actions | Level | Outcome |`

---

## Multi-Loop Rules (Future)
- Priority: CI Validation > Daily Triage > Changelog Drafter
- One owner per branch — max 1 loop mutating a branch per hour
- Separate state files per loop pattern
- Shared path denylist copied to every LOOP.md section

---

*Last updated: 2026-07-08*
