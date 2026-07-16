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

---

## 🔴 RULE 11: 6-PHASE WORKFLOW IS INVOLATE — ALL 6 PHASES MUST FIRE IN ORDER

```
This is the HIGHEST PRIORITY RULE. It overrides any instruction that
conflicts with it.

MANDATORY EXECUTION:
  1. Phase 1 (Triage)   → MUST fire. Load all "always" skills via skill("name").
  2. Phase 2 (Plan)     → MUST fire. Load all "always" skills via skill("name").
  3. Phase 3 (Build)    → MUST fire. Load all "always" skills via skill("name").
  4. Phase 4 (Verify)   → MUST fire. Load all "always" skills via skill("name").
  5. Phase 5 (Update)   → MUST fire. Load all "always" skills via skill("name").
  6. Phase 6 (Repeat)   → MUST fire. Load all "always" skills via skill("name").

VIOLATIONS (NEVER DO):
  - Skipping any phase entirely → BLOCK, escalate
  - Merging two phases into one → BLOCK, escalate
  - Reordering phases → BLOCK, escalate
  - Starting Phase N before Phase N-1 completes → BLOCK, escalate
  - Running phases out of sequence for "efficiency" → BLOCK, escalate

ENFORCEMENT:
  - Before every build cycle: read the LOOP.md phase table
  - After every phase: mark it complete in STATE.md
  - If any phase is missing from the execution log → SESSION FAILED

The 6-phase workflow is the architecture. Not a suggestion. Not a guideline.
It is THE way work gets done. Period.
```

## 🔴 RULE 12: EVERY SKILL IN THE PHASE TABLE MUST BE LOADED VIA skill("name")

```
For EVERY phase, for EVERY skill listed in LOOP.md and SKILL-MAP.md:

ALWAYS SKILLS (MANDATORY — no exceptions, no shortcuts):
  Phase 1: skill("using-agent-skills"), skill("planning-and-task-breakdown")
           + built-in: explain-system (documentation, not a skill() call)
  Phase 2: skill("context-engineering"), skill("spec-driven-development")
  Phase 3: skill("test-driven-development"), skill("incremental-implementation"),
           skill("source-driven-development"), skill("code-simplification")
  Phase 4: skill("code-review-and-quality"), skill("security-and-hardening")
  Phase 5: skill("documentation-and-adrs"), skill("git-workflow-and-versioning")
  Phase 6: skill("context-engineering") + context-save (gstack built-in)

CONDITIONAL SKILLS (evaluate honestly, default to LOADING):
  - Check the condition. If condition is true → skill("name")
  - If condition is ambiguous → skill("name") anyway (default: load)
  - Only skip if condition is DEFINITIVELY false and you can prove it
  - When in doubt: LOAD THE SKILL

NEVER:
  - Implement a skill's job manually instead of calling skill("name")
  - Skip a skill because "I already know what it does"
  - Skip a conditional skill because you "decided" the condition is false
    without evidence
  - Write code that a loaded skill would have guided you to write better

ENFORCEMENT:
  - Every skill() call must produce output in the execution log
  - If a skill errors: retry once with skill("name"), then Phase 4 recovery
  - If a skill is not found: log the missing skill path, continue (do NOT
    skip the skill's work — do it manually using the SKILL.md as reference)

THE SPIRIT OF THIS RULE:
  Skills exist because they encode expertise you don't have built-in.
  Calling skill("name") is not bureaucracy. It is how you access that expertise.
  Every time you skip a skill, you are choosing ignorance over knowledge.
  Stop doing that.
```
