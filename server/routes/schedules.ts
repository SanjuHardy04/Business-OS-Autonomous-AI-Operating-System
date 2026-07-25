import { Hono } from 'hono';
import { writeFileSync } from 'fs';
import { join } from 'path';
import {
  loadSchedules,
  getScheduleById,
  ScheduleDefinitionSchema,
  invalidateCache,
} from '../scheduler/schedules';
import type { ScheduleDefinition } from '../scheduler/schedules';
import { z } from 'zod';

const app = new Hono();

app.get('/', (c) => {
  const schedules = loadSchedules();
  return c.json(schedules);
});

app.get('/:id', (c) => {
  const schedule = getScheduleById(c.req.param('id'));
  if (!schedule) return c.json({ error: 'Schedule not found' }, 404);
  return c.json(schedule);
});

const UpdateSchedulesSchema = z.array(ScheduleDefinitionSchema);

app.put('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) return c.json({ error: 'Request body required' }, 400);
  const parsed = UpdateSchedulesSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues }, 400);
  }
  const ids = parsed.data.map(s => s.id);
  if (new Set(ids).size !== ids.length) {
    return c.json({ error: 'Duplicate schedule IDs detected' }, 400);
  }
  const filePath = join(__dirname, '..', 'scheduler', 'schedules.json');
  writeFileSync(filePath, JSON.stringify(parsed.data, null, 2), 'utf-8');
  invalidateCache();
  return c.json({ success: true, count: parsed.data.length });
});

export default app;
