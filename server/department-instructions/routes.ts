import { Hono } from 'hono';
import { createHandler } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { DEPARTMENTS, SECTION_INFO } from './types';
import type { Department, CreateInstruction, UpdateInstruction } from './types';
import {
  getInstruction, getAllInstructions, createInstruction, updateInstruction,
  deployInstruction, rollbackInstruction, recordTestResults,
  getDeployableCount, getRegistryData, getStaleInstructions, health,
} from './store';
import {
  compileInstructionPrompt, compileAllInstructionsXml, compileCrossDeptContext,
} from './compiler';
import {
  runTestCases, generateTestCases, generateTestRunSummary, checkDeployReadiness,
} from './test-harness';
import { getConfig, updateConfig } from './config';
import { DEPARTMENT_SEEDS, buildSeedInstruction } from './seeds';

function assertDept(c: any): Department {
  const dept = c.req.param('dept') as Department;
  if (!DEPARTMENTS.includes(dept)) throw ApiError.notFound('Department', dept);
  return dept;
}

function assertInstructions(dept: Department) {
  const inst = getInstruction(dept);
  if (!inst) throw ApiError.notFound('Instructions', dept);
  return inst;
}

const router = new Hono();

router.get('/health', createHandler(async (c) => c.json({ ok: true, health: health() })));

router.get('/config', createHandler(async (c) => c.json({ ok: true, config: getConfig() })));

router.patch('/config', createHandler(async (c) => {
  const body = await c.req.json();
  return c.json({ ok: true, config: updateConfig(body) });
}));

router.get('/departments', createHandler(async (c) => c.json({ ok: true, departments: DEPARTMENTS })));

router.get('/sections', createHandler(async (c) => c.json({ ok: true, sections: SECTION_INFO })));

router.get('/registry', createHandler(async (c) => c.json({ ok: true, registry: getRegistryData() })));

router.get('/deployed', createHandler(async (c) => {
  const all = getAllInstructions();
  const deployed = all.filter(inst => inst.deployedAt !== null);
  return c.json({ ok: true, count: deployed.length, instructions: deployed });
}));

router.get('/undeplyed', createHandler(async (c) => {
  const all = getAllInstructions();
  const undep = all.filter(inst => inst.deployedAt === null);
  return c.json({ ok: true, count: undep.length, instructions: undep });
}));

router.get('/deployable', createHandler(async (c) => c.json({ ok: true, count: getDeployableCount() })));

router.get('/stale', createHandler(async (c) => c.json({ ok: true, instructions: getStaleInstructions() })));

router.get('/compiled/:dept', createHandler(async (c) => {
  const dept = assertDept(c);
  const inst = assertInstructions(dept);
  return c.json({ ok: true, compiled: compileInstructionPrompt(inst) });
}));

router.get('/compiled/all', createHandler(async (c) => c.json({ ok: true, xml: compileAllInstructionsXml() })));

router.get('/cross-context/:dept', createHandler(async (c) => {
  const dept = assertDept(c);
  const relatedParam = c.req.query('related') || '';
  const related = relatedParam.split(',').filter(Boolean) as Department[];
  return c.json({ ok: true, context: compileCrossDeptContext(dept, related) });
}));

router.get('/:dept', createHandler(async (c) => {
  const dept = assertDept(c);
  const inst = assertInstructions(dept);
  return c.json({ ok: true, instruction: inst });
}));

router.post('/', createHandler(async (c) => {
  const body = await c.req.json();
  if (!body.department) throw ApiError.badRequest('Missing department');

  const dept = body.department as Department;
  const existing = getInstruction(dept);
  if (existing) throw ApiError.conflict(`Instructions already exist for ${dept}. Use PATCH to update.`);

  const result = await createInstruction(body as CreateInstruction);
  if (!result) throw ApiError.internal('Failed to create instructions');
  return c.json({ ok: true, instruction: result });
}));

router.post('/seed/:dept', createHandler(async (c) => {
  const dept = assertDept(c);
  const seed = DEPARTMENT_SEEDS.find(s => s.department === dept);
  if (!seed) throw ApiError.notFound('Seed template', dept);

  if (getInstruction(dept)) throw ApiError.conflict(`Department ${dept} already has instructions`);

  const inst = buildSeedInstruction(seed);
  const sections: Record<string, { value: string; enabled: boolean }> = {};
  for (const [name, content] of Object.entries(inst.sections)) {
    sections[name] = { value: content.value, enabled: content.enabled };
  }

  const result = await createInstruction({
    department: inst.department,
    sections: sections as any,
    guardrails: inst.guardrails,
    tokenBudget: inst.tokenBudget,
    migrationNotes: inst.migrationNotes,
  });

  if (!result) throw ApiError.internal('Failed to seed instructions');
  return c.json({ ok: true, instruction: result });
}));

router.post('/seed/all', createHandler(async (c) => {
  let success = 0;
  let failed = 0;

  for (const seed of DEPARTMENT_SEEDS) {
    if (getInstruction(seed.department)) { failed++; continue; }
    const inst = buildSeedInstruction(seed);
    const sections: Record<string, { value: string; enabled: boolean }> = {};
    for (const [name, content] of Object.entries(inst.sections)) {
      sections[name] = { value: content.value, enabled: content.enabled };
    }
    const result = await createInstruction({
      department: inst.department,
      sections: sections as any,
      guardrails: inst.guardrails,
      tokenBudget: inst.tokenBudget,
      migrationNotes: inst.migrationNotes,
    });
    if (result) success++;
    else failed++;
  }

  return c.json({ ok: true, results: { success, failed } });
}));

router.patch('/:dept', createHandler(async (c) => {
  const dept = assertDept(c);
  assertInstructions(dept);

  const body = await c.req.json();
  const result = await updateInstruction(dept, body as UpdateInstruction);
  if (!result) throw ApiError.internal('Failed to update instructions');
  return c.json({ ok: true, instruction: result });
}));

router.post('/:dept/deploy', createHandler(async (c) => {
  const dept = assertDept(c);
  const inst = assertInstructions(dept);

  const readiness = checkDeployReadiness(inst);
  if (!readiness.ready) {
    throw ApiError.badRequest(`Deploy readiness check failed: ${readiness.reasons.join('; ')}`);
  }

  const result = await deployInstruction(dept);
  if (!result) throw ApiError.internal('Failed to deploy instructions');
  return c.json({ ok: true, instruction: result });
}));

router.post('/:dept/rollback', createHandler(async (c) => {
  const dept = assertDept(c);
  const result = await rollbackInstruction(dept);
  if (!result) throw ApiError.badRequest('Failed to rollback - no previous version');
  return c.json({ ok: true, instruction: result });
}));

router.post('/:dept/test', createHandler(async (c) => {
  const dept = assertDept(c);
  const inst = assertInstructions(dept);

  const body = await c.req.json().catch(() => ({}));
  const testCount = body.count || 5;
  const testCases = generateTestCases(inst, testCount);
  const run = await runTestCases(dept, testCases, inst);

  if (run.total > 0) await recordTestResults(dept, run.total, run.passed);

  return c.json({ ok: true, run, summary: generateTestRunSummary(run) });
}));

router.get('/:dept/readiness', createHandler(async (c) => {
  const dept = assertDept(c);
  const inst = getInstruction(dept);
  if (!inst) {
    return c.json({ ok: true, readiness: { ready: false, reasons: ['No instructions exist'], score: 0 } });
  }
  return c.json({ ok: true, readiness: checkDeployReadiness(inst) });
}));

router.get('/summary/stats', createHandler(async (c) => {
  const all = getAllInstructions();
  const deployed = all.filter(i => i.deployedAt);
  const deployedScore = deployed.length > 0
    ? deployed.reduce((s, i) => s + i.qualityScore, 0) / deployed.length
    : 0;
  const totalScore = all.length > 0
    ? all.reduce((s, i) => s + i.qualityScore, 0) / all.length
    : 0;

  return c.json({
    ok: true,
    stats: {
      total: all.length,
      deployed: deployed.length,
      pending: all.length - deployed.length,
      deployable: getDeployableCount(),
      avgScore: Math.round(totalScore * 100) / 100,
      avgDeployedScore: Math.round(deployedScore * 100) / 100,
    },
  });
}));

export { router as departmentInstructionsRouter };
