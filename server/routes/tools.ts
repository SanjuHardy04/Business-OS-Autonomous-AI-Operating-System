import { Hono } from 'hono';
import {
  registerDescriptor, getDescriptor, getAllDescriptors,
  clearDescriptors, buildToolPlan, formatToolPlan, planAndFormat,
  getPlanHealth, isToolAllowedInContext, filterToolsByContext,
} from '../tools/descriptor';
import { ToolPlanContextSchema } from '../tools/descriptor-types';
import type { Tool } from '../agents/types';
import { ToolRegistry } from '../agents/tool-registry';
import { DescriptorRegistry } from '../tools/descriptor-registry';

const app = new Hono();
let descriptorRegistry: DescriptorRegistry | null = null;

app.get('/', (c) => {
  const all = getAllDescriptors();
  return c.json(all.map(({ execute, ...rest }) => rest));
});

app.get('/health', (c) => {
  return c.json(getPlanHealth());
});

app.get('/:name', (c) => {
  const desc = getDescriptor(c.req.param('name'));
  if (!desc) return c.json({ error: 'Descriptor not found' }, 404);
  const { execute, ...rest } = desc;
  return c.json(rest);
});

app.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.name || !body.description) {
    return c.json({ error: 'name and description are required' }, 400);
  }
  const tool: Tool = {
    name: body.name,
    description: body.description,
    parameters: body.parameters ?? {},
    execute: async () => null,
  };
  const desc = registerDescriptor(tool, {
    riskLevel: body.riskLevel,
    allowedRoles: body.allowedRoles,
    requiresApproval: body.requiresApproval,
    estimatedCostPerCall: body.estimatedCostPerCall,
    averageDurationMs: body.averageDurationMs,
    timeoutMs: body.timeoutMs,
    tags: body.tags,
    availability: body.availability,
  });
  return c.json({ name: desc.name, registered: true }, 201);
});

app.post('/plan', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.context) {
    return c.json({ error: 'context is required (sandbox, userRole, environment, agentId, availableCapabilities)' }, 400);
  }

  const parsed = ToolPlanContextSchema.safeParse(body.context);
  if (!parsed.success) {
    return c.json({ error: 'Invalid context', details: parsed.error.flatten() }, 400);
  }

  const plan = buildToolPlan(getAllDescriptors(), parsed.data, body.maxTools);
  const formatted = formatToolPlan(plan);
  return c.json({ visible: plan.length, total: getAllDescriptors().length, plan: plan.map(({ execute, ...rest }) => rest), formatted });
});

app.post('/check', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.toolName || !body.context) {
    return c.json({ error: 'toolName and context are required' }, 400);
  }

  const parsed = ToolPlanContextSchema.safeParse(body.context);
  if (!parsed.success) {
    return c.json({ error: 'Invalid context', details: parsed.error.flatten() }, 400);
  }

  const allowed = isToolAllowedInContext(body.toolName, parsed.data);
  return c.json({ toolName: body.toolName, allowed });
});

app.delete('/clear', (c) => {
  clearDescriptors();
  return c.json({ cleared: true });
});

export function initDescriptorRegistry(): DescriptorRegistry {
  if (!descriptorRegistry) {
    descriptorRegistry = new DescriptorRegistry();
  }
  return descriptorRegistry;
}

export function getDescriptorRegistry(): DescriptorRegistry | null {
  return descriptorRegistry;
}

export default app;
