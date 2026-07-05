# 🧠 SYSTEM EXPLANATION TEMPLATE — Complete 24-Section Framework

> Every system in Business OS is explained with this exact template. No section skipped. Every edge case covered. Each section syncs with all others — no contradictions, no gaps.

---

## TOTAL: 24 SECTIONS

---

## 1️⃣ 🎯 MAIN GOAL — *One Sentence*

The single purpose of this system in one clear sentence. A 15-year-old must understand this.

**Rule:** If you can't explain it in one sentence, the system is too complex. Split it.

---

## 2️⃣ 🤷 THE PROBLEM IT SOLVES

| Without This System | The Consequence | How The System Fixes It |
|---------------------|-----------------|------------------------|
| Specific problem that exists today | What damage it causes | How this system eliminates it |
| (real Business OS example) | (measurable impact) | (mechanism that prevents it) |

**Rule:** Every row must reference a real agent, real data, or real scenario from Business OS. No hypothetical "what if" without grounding.

---

## 3️⃣ 🧩 PREREQUISITES — *What Must Exist First*

| Prerequisite System | Why It's Needed | Without It |
|--------------------|----------------|------------|
| #X — System Name | This specific data/feature it must provide | This system cannot function. It will crash on startup or produce garbage output. |

**Rule:** If ANY prerequisite is missing, mark this system as BLOCKED. Do not build until prerequisites exist.

**Checklist:**
- [ ] System #X exists and is verified
- [ ] System #Y data pipeline is operational
- [ ] System #Z API endpoints are available

---

## 4️⃣ 📊 CORE METRICS / COMPONENTS

For EACH metric/component:

### Metric/Component #1: [Name] [emoji]

**What It Measures:** One sentence. 15-year-old level.

**How Scoring/Operation Works:**
```
Concrete formula or logic with real numbers.
Example calculation shown step by step.
```

**Business OS Real Example:** Specific agent, specific action, specific outcome.

**Why This Metric/Component Exists:** The deeper reason — what failure mode does it prevent?

**Edge Cases Table:**

| Scenario | What Happens | Why This Matters |
|----------|-------------|------------------|
| Specific edge case | System response | Why this case can't be ignored |
| Another edge case | System response | What breaks if this isn't handled |

**Rule:** Minimum 4 edge cases per metric/component. Cover: zero-input, max-input, duplicate, conflicting, malicious, outage, race condition.

---

## 5️⃣ 📐 DATA FLOW — *ASCII Pipeline*

```
[Source System] ──data──> [This System: Input Processing]
                                   │
                                   ▼
                          [Core Logic / Engine]
                                   │
                                   ▼
                          [Output Generation]
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                              ▼
            [Storage/Persistence]          [Downstream Systems]

Storage Format: JSON / SQL / Vector / File
Persistence Path: ~/.business-os/...
```

**Rule:** Every arrow must have a labeled data type. Every box must have a file/class name.

---

## 6️⃣ 📐 THE FORMULA — *If Scoring System*

```
Total Score = (Metric1 × Weight1) + (Metric2 × Weight2) + ...
            = (8 × 0.20) + (7 × 0.15) + ...
            = 7.2 / 10
```

**Why Each Weight Was Chosen:**

| Metric | Weight | Reasoning |
|--------|--------|-----------|
| Name | 0.XX | Why this number specifically |

**N/A Metric Handling:**

| Scenario | What Happens to the Formula |
|----------|----------------------------|
| Metric has no data this period | Weight redistributed proportionally to remaining metrics |
| All metrics have no data | System default score applied |

---

## 7️⃣ 🚦 THRESHOLDS — *What Happens at Each Level*

| Score / State Range | Auto-Action | Business Impact | Notification to Founder |
|--------------------|-------------|-----------------|------------------------|
| 9-10 / Green | Description of action | What it means day-to-day | How founder is told |
| 7-8 / Normal | Description | What it means | How founder is told |
| ... | ... | ... | ... |

**Recovery Path:**
```
State X → Condition to recover → Intermediate state → Final restored state
Time estimates for each transition.
```

**Irreversible States:** Which states can NEVER be automatically recovered from.

---

## 8️⃣ 🎯 REAL EXAMPLE — *Full Trace Walkthrough*

**Agent:** [Name] | **Time Period:** [Duration]

### Period 1: [Name/Description]

| Metric | Score | Notes |
|--------|-------|-------|
| Metric A | X/10 | What happened with real details |

**Period 1 Total:** Calculation → Result → Color Status

### Period 2: [Name/Description]

...same structure...

### Final Result: [Summary]

What the system did, what the agent learned, what the founder saw.

**Rule:** At least 3 time periods. Must show a change (score goes up, down, or stays — all three cases demonstrated across different examples).

---

## 9️⃣ 🔥 WORST-CASE SCENARIOS — *Every Failure Mode*

| Scenario Name | Description | What Happens Step by Step | System Response | Why It Works |
|--------------|-------------|--------------------------|-----------------|-------------|
| **The [Name]** [emoji] | Full description of the failure | Trace the failure from trigger to impact | Exact mechanism that catches and handles it | Why the mechanism is sufficient |

**Rule:** Cover these categories at minimum:
1. 🎭 Gaming the system (agent deliberately exploits metrics)
2. 👻 Founder absence (no human input for extended period)
3. 📉 Death spiral (multiple systems failing simultaneously)
4. 🤖 Perfect player (too-good-to-be-true performance)
5. 💥 One-strike (single catastrophic mistake by otherwise perfect agent)
6. 🎢 Oscillator (wildly inconsistent performance)
7. 🚒 Flood (deliberate overload of system)
8. 🔌 Outage (dependency failure)
9. 🧟 Zombie (agent appears active but produces zero value)
10. ⚔️ Collision (two systems making conflicting decisions)

---

## 🔟 🏆 BEST-CASE SCENARIOS — *Every Reward Pattern*

| Scenario Name | Description | System Reward | Long-Term Effect |
|--------------|-------------|--------------|------------------|
| **The [Name]** [emoji] | What the agent did right | How the system responds | What this unlocks for the future |

**Rule:** Cover these categories at minimum:
1. 🌟 Consistent excellence (sustained high performance)
2. 🪁 Comeback (recovery from failure)
3. 🛠️ Self-improver (corrects without human intervention)
4. 💡 Cost guardian (identifies savings proactively)
5. 📢 Honest reporter (self-reports mistakes)
6. 🏅 Perfect team (all agents performing well)

---

## 1️⃣1️⃣ 💥 SYSTEM FAILURE MODES — *What If This System Breaks?*

| Failure | Cause | Detection | Impact | Recovery |
|---------|-------|-----------|--------|----------|
| System crashes | Bug, OOM, corrupt data | How it's detected | What breaks downstream | How to restore |

**Default State When System Is Down:**
- All agents default to: [L0 read-only / last-known-score / max autonomy]
- Why this default is safe

**Backup System / Fallback:**
- Is there a manual override?
- Can the system run in degraded mode?
- What data is lost during outage?

**Rule:** Every system MUST have a documented failure mode. "It never breaks" is not acceptable.

---

## 1️⃣2️⃣ 🚫 DELIBERATE EXCLUSIONS — *What We Didn't Build and Why*

| Feature / Metric | Why It Was Excluded | When It Would Be Added |
|-----------------|--------------------|------------------------|
| Potential feature someone might ask about | Specific reason (cost, complexity, not needed, future) | Condition for inclusion (specific trigger) |

**Rule:** Cover the top 5 questions someone would ask. This prevents "why didn't you add X?" in every review.

---

## 1️⃣3️⃣ 🔗 SYSTEM INTERACTIONS — *Inputs and Outputs*

### Inputs (Data This System Consumes)

| Data | Source System (#) | Format | Frequency | Latency Requirement |
|------|-------------------|--------|-----------|-------------------|
| Specific data field | System #X | JSON/event/etc | Real-time/daily/on-demand | Max delay before stale |

### Outputs (Data This System Produces)

| Data | Destination System (#) | Format | Effect on Destination |
|------|-----------------------|--------|----------------------|
| Specific output | System #Y | JSON/event/etc | What the destination does with it |

**Rule:** Every input must have a source system that exists. Every output must have a destination system that consumes it. No orphan data.

---

## 1️⃣4️⃣ 📊 COST OF DELAY — *What 1 Month Without This System Costs*

| Cost Category | Calculation | Monthly Cost | Annual Cost |
|--------------|-------------|-------------|-------------|
| Wasted model costs | X agents × Y overuse × Z days | $XXX | $X,XXX |
| Founder time wasted | X hours/week × hourly rate | $XXX | $X,XXX |
| Risk exposure | Probability × Impact | $XXX | $X,XXX |
| **Total** | | **$X,XXX** | **$XX,XXX** |

**Rule:** Every cost must have a traceable formula. No made-up numbers. Reference actual agent counts and actual model pricing.

---

## 1️⃣5️⃣ ⚙️ IMPLEMENTATION SCOPE

| Layer | Files Needed | Complexity | Dependencies |
|-------|-------------|------------|--------------|
| Backend types | 1 file (types.ts) | Low (Zod schemas) | None |
| Backend engine | 1 file (engine.ts) | High (scoring logic) | Types |
| Backend store | 1 file (store.ts) | Medium (FileStore) | Types |
| Backend routes | 1 file (routes.ts) | Medium (API endpoints) | Engine, Store |
| Backend seeds | 1 file (seeds.ts) | Low (default data) | Types |
| Frontend component | 2 files (dashboard + settings) | Medium (React) | API client |
| **Total** | **7 files** | **Medium-High** | **See prerequisites** |

**Estimated Build Time:** X-Y days (based on past similar systems)

**Rule:** Always include frontend AND backend scope. "Just backend" creates half a system.

---

## 1️⃣6️⃣ ⚙️ CONFIGURATION & ENV VARS — *Where Are the Knobs?*

Every tunable parameter defined in ONE place. No hardcoded magic numbers in code.

**Configuration File / Location:**
```
server/[system]/config.ts  (or Settings UI tab)
```

**Key Configuration Table:**

| Parameter | Default | Valid Range | Description |
|-----------|---------|-------------|-------------|
| Threshold A | 7 | 1-10 | What it controls |
| Weight B | 0.20 | 0-1.0 | What it controls |
| Interval C | "6h" | cron/ISO | How often it runs |

**Validation:** Every config value validated by Zod schema at startup. Invalid values are rejected with a clear error message — never silently defaulted.

**Env Vars (if applicable):**

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| SYSTEM_FEATURE_FLAG | No | true | Toggle this system on/off without code change |

**Rule:** A founder should be able to change any threshold or weight in under 60 seconds without reading code.

---

## 1️⃣7️⃣ 🧪 TESTING STRATEGY — *How Do You Know It Works?*

### Test Files

| File | What It Tests | Type |
|------|--------------|------|
| `[system].test.ts` | Core logic/scoring — pure functions, no IO | Unit |
| `routes.test.ts` | API endpoints — request/response, error codes | Integration |
| `store.test.ts` | File persistence — read/write/backup/corrupt recovery | Integration |
| `engine.test.ts` | All edge cases, all branches | Unit |

### Test Scenarios Checklist

| Scenario | Input | Expected Output | Why It Matters |
|----------|-------|----------------|----------------|
| Normal operation | Valid input | Correct result | Baseline works |
| Zero / empty data | No data | Graceful default | First run / data loss |
| Max input | 10,000 records | < 1 second | Performance bound |
| Invalid input | Wrong type | Clear error | Input validation |
| Race condition | 2 concurrent writes | No data loss | File lock test |
| Corrupt data | Garbage file | Recovery / reset | Production survival |
| Malicious input | Script injection | Rejected | Security |

### Coverage Target

- Core engine: **100%** branch coverage (no untested code paths)
- Routes: **90%** endpoint coverage (every endpoint tested at least once)
- Store: **95%** — including corrupt file, missing file, lock contention

### Mocking Strategy

- File system: mock or use temp directory
- External APIs: mock all (never call real APIs in tests)
- Time: mock timestamps for deterministic date-based tests

**Rule:** If a line of code doesn't have a test, it doesn't exist. Assume it will fail in production.

---

## 1️⃣8️⃣ 📡 MONITORING & HEALTH — *How Do You Know It's Running?*

### Health Check Endpoint

```
GET /api/[system]/health
→ { status: "ok", uptime: "14d", lastRun: "2m ago", agentsTracked: 38 }
```

**Failure conditions:**
- Last run > 2× expected interval → UNHEALTHY
- Storage write failure → UNHEALTHY
- Data corruption detected → DEGRADED
- All agents missing from tracking → CRITICAL

### Metrics to Track

| Metric | Where | Alert Threshold | Severity |
|--------|-------|----------------|----------|
| Last calculation time | Dashboard | > 30 min since last | Warning |
| Number of agents tracked | Dashboard | ≠ 38 | Critical |
| Score calculation errors | Log | > 0 in 1 hour | Warning |
| Config validation failures | Log | > 0 in 24 hours | Info |
| Storage write latency | Log | > 1 second | Warning |

### Alert Destinations

| Severity | Who Gets Notified | How |
|----------|-------------------|-----|
| Critical | Founder | Dashboard popup + email |
| Warning | Master Orchestrator | Dashboard alert |
| Info | Log only | None |

### Logging Requirements

Every significant event is logged with structured JSON:
```json
{ "event": "score_calculated", "agentId": "...", "score": 7.2, "duration": 142, "timestamp": "..." }
{ "event": "threshold_breached", "agentId": "...", "threshold": 7, "score": 6.5, "action": "demote" }
{ "event": "config_changed", "changedBy": "founder", "field": "demotionThreshold", "old": 7, "new": 6.5 }
```

**Rule:** If an event matters enough to act on, it matters enough to log. If it's not logged, it didn't happen.

---

## 1️⃣9️⃣ 🔐 PERMISSIONS & ACCESS — *Who Can Touch This System's Data?*

### Permission Matrix

| Action | Founder | Master Orch | Dept Head | Worker | Auditor |
|--------|---------|-------------|-----------|--------|---------|
| Read own score | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read any score | ✅ | ✅ | ✅ | ❌ | ✅ |
| Modify own score | ✅ | ❌ | ❌ | ❌ | ❌ |
| Modify any score | ✅ | ❌ | ❌ | ❌ | ❌ |
| Change formula weights | ✅ | ❌ | ❌ | ❌ | ❌ |
| Trigger recalculation | ✅ | ✅ | ❌ | ❌ | ❌ |
| Change thresholds | ✅ | ❌ | ❌ | ❌ | ❌ |
| View audit log | ✅ | ❌ | ❌ | ❌ | ✅ |
| Override score manually | ✅ | ❌ | ❌ | ❌ | ❌ |

**Default-Deny Principle:** If an action is not explicitly listed as ALLOWED, it is DENIED. No implicit permissions.

### Audit Trail

Every permission-sensitive action is logged:
```
timestamp | actorId | action | targetId | oldValue | newValue | allowed
```

**Retention:** Audit log kept for 90 days minimum.

**Tamper Evidence:** Audit log is append-only. Previous entries cannot be modified or deleted. If tampering is detected → CRITICAL alert.

### Isolation Boundaries

- Score data: Worker agents can ONLY read their own score
- Configuration: Only Founder can modify
- Engine: Only Master Orchestrator can trigger recalculations
- Raw data: Does NOT include agent prompts or outputs — only metrics

**Rule:** A scoring system that agents can modify is WORSE than no scoring system. Every permission boundary must be enforced at the system level, not as a "please don't" convention.

---

## 2️⃣0️⃣ 🔄 ROLLBACK & DATA MIGRATION — *What If the First Run Breaks Everything?*

### First-Run Initialization

When this system is deployed for the first time with existing agents:

| Scenario | Handling |
|----------|----------|
| Zero history for all agents | Set baseline score of 5/10 (neutral) for all |
| Partial history (some agents have data, some don't) | Agents with data → calculate real score. Agents without → baseline 5/10 |
| Corrupt history file | Reset that agent to baseline, log warning, do NOT crash |
| Concurrent access during init | File lock acquired before init, released after. Retry 3 times, then fail safe. |

**Safe Default:** If any initialization step fails, the system starts with ALL agents at baseline 5/10. Never crash on startup.

### Rollback Procedure

```
1. Stop the new system service
   systemctl stop business-os-[system]

2. Restore pre-deploy state
   bash scripts/restore-state.sh accountability_scores
   → Restores from the backup taken before deploy

3. Verify old system reads old data format
   curl localhost:3001/api/accountability/health
   → Should return 200 with scores intact

4. Delete new data files (optional, only if corrupted)
   rm -rf ~/.business-os/accountability/v2/
```

**Rollback Window:** 30 minutes from deploy. After 30 minutes, the system has generated enough new data that a full restore may lose work. After 24 hours, a rollback requires manual data merge.

### Backward Compatibility

| Old Format | New Format | Compatibility Handling |
|-----------|------------|----------------------|
| None (first version) | v1 JSON | N/A |
| — | — | New system stores scores in SEPARATE files from existing agent data. Old agent data files are NEVER modified. Other systems continue reading old files without changes. |

### Migration Scripts

| Script | When to Run | What It Does |
|--------|-------------|--------------|
| `scripts/init-[system].sh` | First deploy | Creates data dirs, writes baseline scores, initializes config |
| `scripts/migrate-[system]-v1-to-v2.sh` | Version upgrade | Reads v1 format, transforms to v2, validates, writes, verifies |
| `scripts/rollback-[system].sh` | Emergency | Restores pre-migration backup, verifies old system works |

**Rule:** Every deploy must have a rollback script. If you can't roll back, you can't deploy safely.

---

## 2️⃣1️⃣ 🔄 WHY THIS PHASE + THIS NUMBER

### What the Previous Phase Built
Systems X through Y focused on [capability]. They established [foundation].

### Why This Specific Number
- System [N-2] built [capability] — needed for this system
- System [N-1] built [capability] — feeds data into this system
- **System [N] — THE GAP:** Without this, [N-1] is incomplete. The data from [N-1] has nowhere to go.
- System [N+1] needs THIS system's output to function

### What Breaks Without It
The specific system that would malfunction if this one doesn't exist.

---

## 2️⃣2️⃣ 🏭 SCALING NOTES — *38 → 380 → 3,800 Agents*

| Scale | What Changes | What Breaks | What Must Be Added |
|-------|-------------|-------------|--------------------|
| 38 agents (today) | Current architecture works | Nothing | Nothing |
| 380 agents (10x) | X bottlenecks appear | Y component may time out | Z optimization needed |
| 3,800 agents (100x) | X becomes infeasible | Y architecture collapses | Z redesign needed |

**Rule:** Be honest about where the current architecture fails. Don't claim "it scales infinitely."

---

## 2️⃣3️⃣ 📈 WHY THIS MATTERS FOR THE $1B GOAL

| $1B Requirement | How This System Delivers | Measurable Impact |
|----------------|-------------------------|-------------------|
| Specific requirement for $1B valuation | This system's specific contribution | Quantified outcome |

**Rule:** Connect every contribution to a line item an investor would ask about.

---

## 2️⃣4️⃣ 🎯 TL;DR — *One Paragraph Summary*

> Everything above condensed into a single paragraph. A busy founder reads this and understands the entire system. No jargon. No assumptions. Complete picture in 5 sentences.

**Rule:** If the TL;DR is longer than 5 sentences, the system is too complex. Simplify.

---

## ✅ FINAL VERIFICATION CHECKLIST

Before any system is approved for build:

- [ ] All 24 sections completed (none skipped)
- [ ] Every edge case has a handling mechanism
- [ ] Every prerequisite system exists and is verified
- [ ] Failure mode documented (what if this system breaks?)
- [ ] Deliberate exclusions documented (what's NOT included and why)
- [ ] Data flow connects correctly to upstream and downstream systems
- [ ] Configuration & env vars defined in one place (no magic numbers)
- [ ] Testing strategy defined (files, scenarios, coverage targets)
- [ ] Monitoring & health endpoint documented (how to know it's working)
- [ ] Permissions & access matrix defined (who can read/write what)
- [ ] Rollback & migration plan documented (first-run init + revert)
- [ ] Scaling path identified (what breaks at 10x, 100x)
- [ ] Cost of delay calculated with real numbers
- [ ] Implementation scope estimated (files, complexity, timeline)
- [ ] Phase + number justified (why this system, why now)
- [ ] TL;DR passes the 15-year-old test
- [ ] No contradictions between sections
- [ ] References real Business OS agents, data, and scenarios
