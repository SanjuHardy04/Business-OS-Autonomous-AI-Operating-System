import type { DepartmentSeed } from './seeds';
import { initStores, resetStores, getRegistryData, updateRegistry, health, createInstruction } from './store';
import { getConfig, updateConfig, resetConfig } from './config';
import { compileAllInstructionsXml } from './compiler';
import { DEPARTMENT_SEEDS, buildSeedInstruction } from './seeds';
import { logger } from '../observability/logger';

let initialized = false;
let dataDir = '';

export function init(dataDirectory: string): void {
  if (initialized) {
    logger.warn('dept-instructions', 'Already initialized');
    return;
  }

  dataDir = dataDirectory;
  initStores(dataDir);
  initialized = true;
  logger.info('dept-instructions', `Department Instructions initialized (${dataDir})`);
}

export function shutdown(): void {
  if (!initialized) return;
  resetStores();
  resetConfig();
  initialized = false;
  logger.info('dept-instructions', 'Department Instructions shut down');
}

export async function seedDepartment(dept: DepartmentSeed): Promise<boolean> {
  if (!initialized) {
    logger.error('dept-instructions', 'Cannot seed: not initialized');
    return false;
  }

  const inst = buildSeedInstruction(dept);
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

  if (result) {
    logger.info('dept-instructions', `Seeded ${dept.department} v${result.version}`);
  }
  return result !== null;
}

export async function seedAll(): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;

  for (const seed of DEPARTMENT_SEEDS) {
    const ok = await seedDepartment(seed);
    if (ok) success++;
    else failed++;
  }

  await updateRegistry();
  logger.info('dept-instructions', `Seeded ${success}/${DEPARTMENT_SEEDS.length} departments (${failed} failed)`);
  return { success, failed };
}

export function getState(): Record<string, unknown> {
  return {
    initialized,
    config: getConfig(),
    registry: getRegistryData(),
    health: health(),
  };
}

export { getInstruction, getAllInstructions, createInstruction, updateInstruction, deployInstruction, rollbackInstruction, recordTestResults, getDeployableCount, getRegistryData, health } from './store';
export { getConfig, updateConfig } from './config';
export { compileInstructionPrompt, compileAllInstructions, compileAllInstructionsXml, compileCrossDeptContext, validateCompilation } from './compiler';
export type { CompilationResult, CompileOptions } from './compiler';
export { runTestCases, generateTestCases, generateTestRunSummary, checkDeployReadiness, TEST_CASE_TEMPLATES } from './test-harness';
export type { TestCase, TestResult, TestRun } from './test-harness';
export { DEPARTMENTS, SECTION_NAMES, GUARDRAIL_TYPES, SECTION_INFO, GUARDRAIL_INFO, calculateQualityScore, getScoreColor, getScoreLabel, generateVersion, generateInstructionId, sectionLabel } from './types';
export type { DepartmentInstruction, CreateInstruction, UpdateInstruction, Department, SectionName, GuardrailType } from './types';
export type { RegistryEntry } from './store';
