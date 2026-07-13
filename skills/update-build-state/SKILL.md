# 🔄 UPDATE BUILD STATE — Triggered by "now update"

> **Trigger phrase:** `now update` (case-insensitive)
> **Action:** Read this file, then execute every instruction below exactly as written.
> **Scope:** All 18 tracking files across `memory/`, `.opencode/`, `docs/ops/`, root.
> **No asking.** No skipping. Every file checked, every file updated.

---

## 🧠 BEFORE YOU START

Read the current project context:
- `git log --oneline -3` — what just shipped
- Read the build output/status from the conversation context (system number, name, test count, bug count, file count, phase)

Set these variables (from the build just completed):
```
SYSTEM_NUM="37"
SYSTEM_NAME="Customer Trust System"
TESTS="47"
BUGS="0"
FILES="12 files"
PHASE="B"
ENTRY="| 2026-07-13 | ~90m | build-#37-customer-trust | 9+1+1+1=12 files | Built #37... | L2 | ✅ |"
```

---

## 📁 FILE-BY-FILE UPDATE INSTRUCTIONS

### TIER 1 — EVERY BUILD (7 files, always update)

---

### 1. `memory/MISSING_FEATURES_TODO.md`

**Find:** The unchecked `[ ] #N — SYSTEM NAME`
**Replace:** `[ ]` → `[x]` and append `✅ Test Engine (N tests, N bugs)`
**Example:**
```
- [ ] **#37 — CUSTOMER TRUST SYSTEM**
→
- [x] **#37 — CUSTOMER TRUST SYSTEM** ✅ Test Engine (47 tests, 0 bugs)
```

---

### 2. `memory/MONTH1_BUILD_PLAN.md`

**Find:** `### [ ] #N — System Name 🤝`
**Replace:** `### [x] #N — System Name 🤝 ✅ (YYYY-MM-DD — N tests, N bugs)`

**Find:** Phase B progress line:
```
Phase B (Agent Safety): [x] #44/#134  [x] #45  [x] #49  [ ] #37 ...
```
**Replace:** change `[ ]` → `[x]` for the built system.

**Find:** Total counter:
```
Total: 8/25 — Building (8 done: ...)
```
**Replace:** bump the count.

---

### 3. `.opencode/BUILD_STATUS.md`

**Append a full build entry at the bottom** (before the next system's entry if any):

Format:
```
## YYYY-MM-DD -- System #N: System Name — All N Tests Passing

**System:** #N — System Name (Phase X, ...)

**Scope:** 1-2 paragraph summary of what was built.

**Files:**
- `file1` — description
- `file2`

**Bugs fixed during build:**
1. bug description

**Result:** N/N tests pass. `tsc --noEmit` 0 errors.
```

**Update progress counters:**
- `- **Total systems:** 156 (N built · M remaining)`
- `- **Overall progress:** N/156 systems shipped (X.X%)`
- Phase line in `## PHASE X` section: add `#N ✅` if first in that phase
- Month 1 plan line: bump Phase B count (`Phase B 6/7`)

---

### 4. `.opencode/BUILD_CHECKLIST.md`

**Append a new section** at the end of the file:

```
### Known Bug Patterns from System #N — System Name (YYYY-MM-DD)
- [ ] **Pattern 1** — explanation
- [ ] **Pattern 2** — explanation
...
```

Add 1-7 patterns. Every bug encountered during the build = 1 pattern.

---

### 5. `memory/loop-run-log.md`

**Append one new row:**

```
| YYYY-MM-DD | ~Duration | build-#N-system-name | Files count | Action summary | L2 | ✅ |
```

Columns:
- Date | Duration | Pattern | Items Found | Actions Taken | Level | Outcome

---

### 6. `.opencode/SESSION_CONTEXT.md`

**Overwrite the entire file** with:

```
# SESSION CONTEXT — YYYY-MM-DD

## Objective
Build System #N (System Name) — N/N tests pass

## Important Details
- key decisions made
- Boss-approved scope

## Work State
### Completed
- list each file created
- list each bug fixed

### Active
- (none)

### Blocked
- (none)

## Next Move
1. Next system to build
2. ...

## Relevant Files
- `path/to/file` — description
```

---

### 7. `memory/PROJECT_MEMORY.md`

**Update only if** the new system added new directories, agents, or architecture changes:
- Add new directories to the file structure map
- Add new agents to the agents table (if any seed agents were created)
- Update "Systems Built" section count

If no structural changes, add one line: `- System #N (System Name) — built YYYY-MM-DD`

---

### TIER 2 — BUG FIXES (2 files, update when bugs were fixed during build)

---

### 8. `docs/ops/bug-fixing-todo.md`

**Find** each bug tracked in the todo. Mark `[x]` next to fixed items.
Update header count: `## Fixed So Far: N`

---

### 9. `docs/ops/bug-fixing-log.md`

**Append entry:**

```
## Entry #NEXT | YYYY-MM-DD | System #N
**System:** System Name
**Bug:** description
**Fix:** what was done
**Tests:** N/N tests pass
```

---

### TIER 3 — END OF PHASE / PERIODIC (5 files, check each)

---

### 10. `memory/ROADMAP_4MONTH.md`

**Check if** the completed system changes phase completion status.
Update progress counters at the top if applicable.

---

### 11. `docs/ops/everyday-project-testing-log.md`

**If tests were run this session,** append a row with results.

---

### 12. `docs/ops/TESTING_MEMORY.md`

**Only if** test strategy changed or new test types were added.

---

### 13. `docs/ops/TESTING_BLUEPRINT.md`

**Only if** the testing blueprint needs updating.

---

### 14. `docs/ops/AUDIT_REPORT.md`

**Only if** a new audit was run this session.

---

### 15. `LOOP.md`

**Only if** loop configuration changed (attempt caps, denylist, etc.).

---

### TIER 4 — NEVER UPDATE (3 files, skip always)

| File | Reason |
|------|--------|
| `memory/README.md` | Memory folder guide — one-time doc |
| `.opencode/PROJECT_RULES.md` | Project rules — manual only |
| `.opencode/SYSTEM_EXPLANATION_TEMPLATE.md` | Template — manual only |

---

## ✅ VERIFICATION CHECKLIST

After all updates, verify:

```
☐ MISSING_FEATURES_TODO.md — [#N] now [x]
☐ MONTH1_BUILD_PLAN.md — [#N] now [x], counter bumped
☐ BUILD_STATUS.md — entry appended, % bumped, phase updated
☐ BUILD_CHECKLIST.md — new patterns appended at end
☐ loop-run-log.md — row appended
☐ SESSION_CONTEXT.md — overwritten with fresh state
☐ PROJECT_MEMORY.md — updated if structural changes
☐ bug-fixing-todo.md — fixed items marked [x]
☐ bug-fixing-log.md — entry appended (if bugs fixed)
```

**All 18 files checked. 7 updated (Tier 1). 2 updated if bugs (Tier 2). 5 checked (Tier 3). 3 skipped (Tier 4).**

---

## 🚀 TRIGGER SUMMARY

```
Boss says:      "now update"
I do:           read this SKILL.md → execute all 18 file instructions → report back
Boss says:      "now update" again next session
I do:           same flow — reads this file fresh every time
```
