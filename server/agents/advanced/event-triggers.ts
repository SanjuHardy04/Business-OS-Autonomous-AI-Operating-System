import { randomUUID } from 'crypto';
import { z } from 'zod';

function globMatch(pattern: string, value: string): boolean {
  if (pattern === '*') return true;
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i').test(value);
}

export const PayloadFilterSchema = z.record(z.string(), z.unknown());
export type PayloadFilter = z.infer<typeof PayloadFilterSchema>;

export const EventTriggerSpecSchema = z.object({
  triggerId: z.string().optional(),
  name: z.string().min(1),
  description: z.string().default(''),
  eventType: z.string().min(1),
  source: z.string().optional(),
  payloadFilter: PayloadFilterSchema.optional(),
  maxFires: z.number().int().nonnegative().optional(),
  cooldownMs: z.number().int().nonnegative().default(0),
  enabled: z.boolean().default(true),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type EventTriggerSpec = z.input<typeof EventTriggerSpecSchema>;

export const EventTriggerRecordSchema = z.object({
  triggerId: z.string(),
  name: z.string().min(1),
  description: z.string().default(''),
  eventType: z.string().min(1),
  source: z.string().nullable().default(null),
  payloadFilter: PayloadFilterSchema.nullable().default(null),
  maxFires: z.number().int().nonnegative().nullable().default(null),
  cooldownMs: z.number().int().nonnegative().default(0),
  enabled: z.boolean().default(true),
  fireCount: z.number().int().nonnegative().default(0),
  lastFiredAt: z.string().nullable().default(null),
  lastFireResult: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});
export type EventTriggerRecord = z.infer<typeof EventTriggerRecordSchema>;

export const EventTriggerConfigSchema = z.object({
  maxTriggers: z.number().int().positive().default(1000),
  maxFilterDepth: z.number().int().positive().default(5),
});
export type EventTriggerConfig = z.infer<typeof EventTriggerConfigSchema>;

export const EventTriggerMatchSchema = z.object({
  triggerId: z.string(),
  name: z.string(),
  eventType: z.string(),
  matchedAt: z.string(),
});
export type EventTriggerMatch = z.infer<typeof EventTriggerMatchSchema>;

export const EventTriggerStatsSchema = z.object({
  totalTriggers: z.number().int().nonnegative(),
  enabledTriggers: z.number().int().nonnegative(),
  totalFires: z.number().int().nonnegative(),
  latestFireAt: z.string().nullable(),
  byEventType: z.record(z.string(), z.number().int().nonnegative()),
});
export type EventTriggerStats = z.infer<typeof EventTriggerStatsSchema>;

export const EventTriggerHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalTriggers: z.number().int().nonnegative(),
  enabledTriggers: z.number().int().nonnegative(),
  activeTriggers: z.number().int().nonnegative(),
  totalFires: z.number().int().nonnegative(),
});
export type EventTriggerHealth = z.infer<typeof EventTriggerHealthSchema>;

export class EventTriggerEngine {
  private config: EventTriggerConfig;
  private triggers: Map<string, EventTriggerRecord> = new Map();
  private totalFires: number = 0;

  constructor(config?: Partial<EventTriggerConfig>) {
    this.config = EventTriggerConfigSchema.parse(config ?? {});
  }

  getConfig(): EventTriggerConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<EventTriggerConfig>): EventTriggerConfig {
    this.config = EventTriggerConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  registerTrigger(spec: EventTriggerSpec): EventTriggerRecord {
    const parsed = EventTriggerSpecSchema.parse(spec);
    if (this.triggers.size >= this.config.maxTriggers) {
      throw new Error(`Max triggers (${this.config.maxTriggers}) reached`);
    }
    const now = new Date().toISOString();
    const record: EventTriggerRecord = {
      triggerId: parsed.triggerId ?? randomUUID(),
      name: parsed.name,
      description: parsed.description,
      eventType: parsed.eventType,
      source: parsed.source ?? null,
      payloadFilter: parsed.payloadFilter ?? null,
      maxFires: parsed.maxFires ?? null,
      cooldownMs: parsed.cooldownMs,
      enabled: parsed.enabled,
      fireCount: 0,
      lastFiredAt: null,
      lastFireResult: null,
      createdAt: now,
      updatedAt: now,
      metadata: parsed.metadata,
    };
    this.triggers.set(record.triggerId, record);
    return { ...record };
  }

  removeTrigger(triggerId: string): boolean {
    return this.triggers.delete(triggerId);
  }

  getTrigger(triggerId: string): EventTriggerRecord | undefined {
    return this.triggers.get(triggerId);
  }

  getAllTriggers(): EventTriggerRecord[] {
    return Array.from(this.triggers.values());
  }

  getEnabledTriggers(): EventTriggerRecord[] {
    return Array.from(this.triggers.values()).filter(t => t.enabled);
  }

  private payloadMatches(filter: PayloadFilter, payload: Record<string, unknown>): boolean {
    const depth = this.config.maxFilterDepth;
    const check = (f: Record<string, unknown>, p: Record<string, unknown>, d: number): boolean => {
      if (d > depth) return true;
      for (const [key, val] of Object.entries(f)) {
        if (typeof val === 'object' && val !== null && !Array.isArray(val) && typeof p[key] === 'object' && p[key] !== null) {
          if (!check(val as Record<string, unknown>, p[key] as Record<string, unknown>, d + 1)) return false;
        } else {
          if (p[key] === undefined || p[key] !== val) return false;
        }
      }
      return true;
    };
    return check(filter, payload, 0);
  }

  evaluateEvent(event: { type: string; source?: string; payload?: Record<string, unknown> }): EventTriggerMatch[] {
    const matches: EventTriggerMatch[] = [];
    const now = new Date().toISOString();
    for (const trigger of this.getEnabledTriggers()) {
      if (trigger.maxFires !== null && trigger.fireCount >= trigger.maxFires) continue;
      if (trigger.cooldownMs > 0 && trigger.lastFiredAt) {
        const elapsed = Date.now() - new Date(trigger.lastFiredAt).getTime();
        if (elapsed < trigger.cooldownMs) continue;
      }
      if (!globMatch(trigger.eventType, event.type)) continue;
      if (trigger.source && !globMatch(trigger.source, event.source ?? '')) continue;
      if (trigger.payloadFilter && event.payload && !this.payloadMatches(trigger.payloadFilter, event.payload)) continue;
      matches.push({ triggerId: trigger.triggerId, name: trigger.name, eventType: trigger.eventType, matchedAt: now });
    }
    return matches;
  }

  fireTrigger(triggerId: string, result?: string): EventTriggerRecord | undefined {
    const trigger = this.triggers.get(triggerId);
    if (!trigger) return undefined;
    trigger.fireCount += 1;
    trigger.lastFiredAt = new Date().toISOString();
    trigger.lastFireResult = result ?? null;
    trigger.updatedAt = new Date().toISOString();
    this.totalFires += 1;
    if (trigger.maxFires !== null && trigger.fireCount >= trigger.maxFires) {
      trigger.enabled = false;
    }
    return { ...trigger };
  }

  getStats(): EventTriggerStats {
    const all = this.getAllTriggers();
    const byEventType: Record<string, number> = {};
    for (const t of all) {
      byEventType[t.eventType] = (byEventType[t.eventType] || 0) + 1;
    }
    const dates = all.map(t => t.lastFiredAt).filter(Boolean) as string[];
    dates.sort();
    return {
      totalTriggers: all.length,
      enabledTriggers: all.filter(t => t.enabled).length,
      totalFires: this.totalFires,
      latestFireAt: dates.length > 0 ? dates[dates.length - 1] : null,
      byEventType,
    };
  }

  getHealth(): EventTriggerHealth {
    const all = this.getAllTriggers();
    const enabled = all.filter(t => t.enabled);
    const active = enabled.filter(t => t.fireCount > 0);
    const status: EventTriggerHealth['status'] =
      all.length === 0 ? 'degraded' :
      enabled.length === 0 ? 'degraded' :
      'healthy';
    return {
      status,
      totalTriggers: all.length,
      enabledTriggers: enabled.length,
      activeTriggers: active.length,
      totalFires: this.totalFires,
    };
  }

  exportData(): { config: EventTriggerConfig; triggers: EventTriggerRecord[]; totalFires: number } {
    return {
      config: { ...this.config },
      triggers: this.getAllTriggers().map(t => ({ ...t })),
      totalFires: this.totalFires,
    };
  }

  importData(data: { config?: EventTriggerConfig; triggers?: EventTriggerRecord[]; totalFires?: number }): { triggers: number } {
    let imported = 0;
    if (data.triggers) {
      for (const t of data.triggers) {
        const parsed = EventTriggerRecordSchema.parse(t);
        this.triggers.set(parsed.triggerId, parsed);
        imported++;
      }
    }
    if (data.config) {
      this.config = EventTriggerConfigSchema.parse(data.config);
    }
    if (typeof data.totalFires === 'number') {
      this.totalFires = data.totalFires;
    }
    return { triggers: imported };
  }
}

export const eventTriggerEngine = new EventTriggerEngine();
