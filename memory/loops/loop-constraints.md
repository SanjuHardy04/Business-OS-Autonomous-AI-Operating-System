# loop-constraints.md — Binding Safety Rules

> These rules are ABSOLUTE. The loop MUST NOT violate them under any circumstance.

---

## RULE 1: NEVER DELETE CODE WITHOUT APPROVAL

```
CHECK: git diff before and after every build phase.
IF any file has deletions (- lines), and the deletions were not
explicitly approved by Boss:
  -> BLOCK the build
  -> Escalate to Boss with:
     - Exact list of deleted lines
     - Why they were deleted
     - Diff preview
  -> Wait for explicit approval before continuing
```

## RULE 2: 3-ATTEMPT CAP

```
Max 3 retries per feature across ALL phases combined.
On attempt 3 failure:
  -> STOP immediately
  -> Write post-mortem to memory/loops/post-mortems/<feature>-<date>.md
  -> Escalate to Boss with:
     - What was tried
     - What failed at each attempt
     - What was learned
     - Next recommended approach
  -> Do NOT retry. Ever. For this feature.
```

## RULE 3: PATH DENYLIST

```
NEVER auto-edit these paths without explicit Boss approval
("APPROVED override for <path>"):

  - .env, .env.*
  - **/secrets/**
  - **/credentials/**
  - **/*_key* (e.g. api_key.json, private_key.pem)
  - **/*_secret*
  - auth/**
  - payments/**
  - billing/**
  - **/migrations/**
  - k8s/production/**
  - **/.terraform/**
```

## RULE 4: TESTS MUST PASS 100%

```
BEFORE marking a feature done:
  - Run ALL tests (not just new ones)
  - EVERY test must pass
  - Zero regressions from existing tests
  - If tests fail -> Phase 4 debugging-and-error-recovery
  - If tests still fail after 3 attempts -> RULE 2 trigger
```

## RULE 5: ONE FEATURE AT A TIME

```
- Never build 2+ features simultaneously
- Never skip ahead in the TODO order
- Each feature must be:
  1. Triaged
  2. Planned (Boss approved)
  3. Built
  4. Verified
  5. Updated in tracking
  ...before the next feature starts
```

## RULE 6: STATE FILE IS SOURCE OF TRUTH

```
- READ STATE.md before every phase
- WRITE STATE.md after every phase
- If STATE.md and TODO file disagree -> STATE.md wins for position,
  TODO file wins for content
- Save state before attempting any risky operation
```

## RULE 7: ESCALATE ON AMBIGUITY

```
- If a feature spec is unclear -> ask Boss, do NOT guess
- If a reference implementation is missing -> ask Boss
- If two interpretations are equally valid -> ask Boss
- Never make assumptions about Boss's intent
```

## RULE 8: REPORT FIRST, BUILD SECOND

```
Level 1 (L1): Triage + explain only. No building.
Level 2 (L2): Build + verify. Show Boss before merge.
Level 3 (L3): Full auto. Only ping for failures.

Start at L1 for first run. Only escalate to L2 when Boss approves.
Only escalate to L3 after 5 successful L2 builds.
```

## RULE 9: LEARNINGS PERSIST

```
After each build:
  - What went well? (add to learnings.md)
  - What went wrong? (add to learnings.md + BUILD_CHECKLIST.md)
  - What pattern should we reuse? (add to learnings.md)
  - What should we NEVER do again? (add to learnings.md)

Future builds read learnings.md first to avoid repeating mistakes.
```

## RULE 10: KILL SWITCH

```
touch memory/loops/STOP  ->  Loop checks this file before every phase.
                           If present -> abort immediately.
                           If not present -> continue.

To resume after kill: rm memory/loops/STOP
```
