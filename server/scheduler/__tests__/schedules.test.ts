import { describe, it, expect, beforeEach } from 'bun:test';
import {
  loadSchedules,
  getScheduleById,
  getSchedulesByCategory,
  getSchedulesByAgent,
  getSchedulesByTag,
  getEnabledSchedules,
  scheduleToCronTaskSpec,
  loadCronTaskSpecs,
  invalidateCache,
} from '../schedules';
import type { ScheduleDefinition } from '../schedules';

beforeEach(() => {
  invalidateCache();
});

describe('loadSchedules', () => {
  it('loads all 9 schedules from JSON', () => {
    const schedules = loadSchedules();
    expect(schedules.length).toBe(9);
  });

  it('each schedule has required fields', () => {
    const schedules = loadSchedules();
    for (const s of schedules) {
      expect(s.id).toBeTruthy();
      expect(s.name).toBeTruthy();
      expect(s.agentId).toBeTruthy();
      expect(s.cronExpression).toBeTruthy();
      expect(s.cronExpression.split(' ').length).toBe(5);
      expect(s.priority).toBeGreaterThanOrEqual(1);
      expect(s.priority).toBeLessThanOrEqual(5);
    }
  });

  it('caches results after first load', () => {
    const first = loadSchedules();
    const second = loadSchedules();
    expect(first).toBe(second);
  });

  it('invalidates cache on demand', () => {
    const first = loadSchedules();
    invalidateCache();
    const second = loadSchedules();
    expect(first).not.toBe(second);
    expect(second.length).toBe(9);
  });

  it('all schedule IDs are unique', () => {
    const schedules = loadSchedules();
    const ids = schedules.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all schedules have valid categories', () => {
    const schedules = loadSchedules();
    const categories = schedules.map(s => s.category);
    const valid = ['analytics', 'revenue', 'maintenance', 'monitoring', 'content', 'engagement'];
    for (const c of categories) {
      expect(valid).toContain(c);
    }
  });
});

describe('getScheduleById', () => {
  it('finds schedule by id', () => {
    const s = getScheduleById('morning-briefing');
    expect(s).toBeDefined();
    expect(s!.agentId).toBe('the-helper');
    expect(s!.cronExpression).toBe('0 6 * * *');
  });

  it('returns undefined for unknown id', () => {
    expect(getScheduleById('nonexistent')).toBeUndefined();
  });
});

describe('getSchedulesByCategory', () => {
  it('returns schedules for matching category', () => {
    const monitoring = getSchedulesByCategory('monitoring');
    expect(monitoring.length).toBeGreaterThanOrEqual(2);
    expect(monitoring.every(s => s.category === 'monitoring')).toBe(true);
  });

  it('returns empty array for unknown category', () => {
    expect(getSchedulesByCategory('unknown')).toEqual([]);
  });
});

describe('getSchedulesByAgent', () => {
  it('returns schedules assigned to agent', () => {
    const helper = getSchedulesByAgent('the-helper');
    expect(helper.length).toBeGreaterThanOrEqual(4);
    expect(helper.every(s => s.agentId === 'the-helper')).toBe(true);
  });

  it('returns empty array for unknown agent', () => {
    expect(getSchedulesByAgent('nonexistent')).toEqual([]);
  });
});

describe('getSchedulesByTag', () => {
  it('returns schedules with matching tag', () => {
    const core = getSchedulesByTag('core');
    expect(core.length).toBeGreaterThanOrEqual(3);
    expect(core.every(s => s.tags.includes('core'))).toBe(true);
  });

  it('returns empty array for unknown tag', () => {
    expect(getSchedulesByTag('nonexistent')).toEqual([]);
  });
});

describe('getEnabledSchedules', () => {
  it('returns only enabled schedules', () => {
    const enabled = getEnabledSchedules();
    expect(enabled.every(s => s.enabled)).toBe(true);
  });

  it('all 9 schedules are enabled by default', () => {
    expect(getEnabledSchedules().length).toBe(9);
  });
});

describe('scheduleToCronTaskSpec', () => {
  it('converts to valid CronTaskSpec', () => {
    const def: ScheduleDefinition = {
      id: 'test-job',
      name: 'Test Job',
      description: 'A test',
      category: 'testing',
      priority: 3,
      agentId: 'test-agent',
      cronExpression: '*/5 * * * *',
      input: { foo: 'bar' },
      tags: ['test'],
      enabled: true,
    };
    const spec = scheduleToCronTaskSpec(def);
    expect(spec.name).toBe('test-job');
    expect(spec.agentId).toBe('test-agent');
    expect(spec.cronExpression).toBe('*/5 * * * *');
    expect(spec.input).toEqual({ foo: 'bar' });
    expect(spec.enabled).toBe(true);
    expect(spec.metadata).toEqual({
      scheduleId: 'test-job',
      displayName: 'Test Job',
      description: 'A test',
      category: 'testing',
      priority: 3,
      tags: 'test',
    });
  });

  it('preserves maxRuns when set', () => {
    const def: ScheduleDefinition = {
      id: 'limited',
      name: 'Limited',
      description: '',
      category: '',
      priority: 3,
      agentId: 'a1',
      cronExpression: '* * * * *',
      input: {},
      tags: [],
      enabled: true,
      maxRuns: 5,
    };
    const spec = scheduleToCronTaskSpec(def);
    expect(spec.maxRuns).toBe(5);
  });

  it('omits maxRuns when undefined', () => {
    const def: ScheduleDefinition = {
      id: 'unlimited',
      name: 'Unlimited',
      description: '',
      category: '',
      priority: 3,
      agentId: 'a1',
      cronExpression: '* * * * *',
      input: {},
      tags: [],
      enabled: true,
    };
    const spec = scheduleToCronTaskSpec(def);
    expect(spec.maxRuns).toBeUndefined();
  });

  it('marks disabled schedule in output', () => {
    const def: ScheduleDefinition = {
      id: 'disabled-job',
      name: 'Disabled',
      description: '',
      category: '',
      priority: 3,
      agentId: 'a1',
      cronExpression: '0 6 * * *',
      input: {},
      tags: [],
      enabled: false,
    };
    const spec = scheduleToCronTaskSpec(def);
    expect(spec.enabled).toBe(false);
  });
});

describe('loadCronTaskSpecs', () => {
  it('converts all 9 schedules to CronTaskSpecs', () => {
    const specs = loadCronTaskSpecs();
    expect(specs.length).toBe(9);
    for (const spec of specs) {
      expect(spec.name).toBeTruthy();
      expect(spec.agentId).toBeTruthy();
      expect(spec.cronExpression).toBeTruthy();
      expect(spec.metadata).toBeDefined();
      expect(spec.metadata!.scheduleId).toBeTruthy();
    }
  });

  it('each spec has unique name', () => {
    const specs = loadCronTaskSpecs();
    const names = specs.map(s => s.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('includes metadata with displayName and description', () => {
    const specs = loadCronTaskSpecs();
    const morning = specs.find(s => s.name === 'morning-briefing');
    expect(morning).toBeDefined();
    expect(morning!.metadata!.displayName).toBe('Morning Briefing');
    expect(morning!.metadata!.description).toContain('briefing');
  });
});
