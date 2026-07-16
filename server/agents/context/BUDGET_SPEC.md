# SPEC #30 — Context Window Budget Management

## Goal
Per-agent token budget tracking that warns, compresses, or stops agents before context overflow crashes.

## Why
Context overflow crashes agents silently. A Marketing AI writing a 200K-token campaign brief should be warned at 70%, compressed at 80%, and gracefully stopped at 95% — never crash.

## Design

### Class: `ContextBudgetManager`
One instance per agent. Tracks used tokens against `maxTokens` and exposes 3 thresholds.

### Thresholds (configurable, defaults):
| Level | Threshold | Behavior |
|-------|-----------|----------|
| `normal` | < 70% | No action |
| `warning` | >= 70% | Warn agent/UI |
| `compression` | >= 80% | Trigger context compression |
| `critical` | >= 95% | Stop execution, prevent overflow crash |

### Public API

```typescript
class ContextBudgetManager {
  constructor(config: ContextBudgetConfig)

  // Track N tokens consumed. Returns current snapshot.
  trackUsage(tokens: number): BudgetSnapshot

  // Get current snapshot without recording.
  getSnapshot(): BudgetSnapshot

  // Reset budget (e.g., after compression freed space).
  reset(usedTokens?: number): void

  // Get current level.
  getLevel(): BudgetLevel

  // Convenience checks against current level.
  shouldWarn(): boolean
  shouldCompress(): boolean
  shouldStop(): boolean
}
```

### Types

```typescript
interface ContextBudgetConfig {
  agentId: string;
  maxTokens: number;
  warningThreshold?: number;      // default 0.7
  compressionThreshold?: number;  // default 0.8
  stopThreshold?: number;          // default 0.95
}

type BudgetLevel = 'normal' | 'warning' | 'compression' | 'critical';

interface BudgetSnapshot {
  agentId: string;
  maxTokens: number;
  usedTokens: number;
  availableTokens: number;
  usageRatio: number;
  level: BudgetLevel;
}
```

## Edge Cases
1. Zero or negative token tracking → throw RangeError
2. Over-tracking past 100% → still `critical`, no crash
3. Reset with negative value → throw RangeError
4. Reset with 0 → back to `normal`
5. Exactly at threshold boundaries → inclusive (>= triggers the level)
6. Custom thresholds: if warning > compression, swap silently
7. maxTokens = 0 → level always `critical`
8. Multiple trackUsage calls accumulate correctly
9. Fractional ratios from uneven token counts

## Test Plan
- Normal operation (under threshold)
- Warning threshold (exactly at 70%)
- Compression threshold (exactly at 80%)
- Critical threshold (exactly at 95%)
- Past critical (>95%)
- Accumulation across multiple trackUsage calls
- Reset back to normal
- Reset to specific value
- Custom thresholds
- Warning > compression (auto-swap)
- Zero maxTokens edge case
- Negative tokens throws
- Negative reset throws
- shouldWarn / shouldCompress / shouldStop reflect current level
- Level monotonic (never goes down without reset)
