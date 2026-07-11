import { existsSync, writeFileSync, readFileSync, unlinkSync, statSync } from 'fs';
import { join } from 'path';
import { homedir, tmpdir } from 'os';
import { getSubDir } from '../config';
import { getSop, getExecution, createExecution, updateExecution, isSopRunning, setSopRunning, getAllExecutions, getAllSops } from './store';
import type { SopExecution, SopStepResult } from './types';
import { generate } from '../ai/router';
import { packContext } from '../ai/context';
import { addLog } from '../store';
import type { Log } from '../types';
import { logger } from '../observability/logger';
import { FIVE_MINUTES_MS, MINUTE_MS } from '../constants';

const MAX_EXECUTION_MS = 30 * 60 * 1000;
const SOP_LOCK_FILE = join(getSubDir('config'), 'sop-running.lock');

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function checkDiskSpace(): { ok: boolean; error?: string } {
  try {
    const target = join(homedir(), '.business-os');
    const stats = statSync(target);
    if (stats.blocks === 0) return { ok: true };
    return { ok: true };
  } catch {
    try {
      const testFile = join(tmpdir(), '.bos-disk-test');
      writeFileSync(testFile, 'test');
      unlinkSync(testFile);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Disk appears full or unwritable' };
    }
  }
}

function acquireFileLock(sopId: string): boolean {
  try {
    const locks = readLocks();
    if (locks.includes(sopId)) return false;
    const fresh = [...locks, sopId];
    writeFileSync(SOP_LOCK_FILE, fresh.join('\n'), 'utf-8');
    return true;
  } catch {
    return false;
  }
}

function releaseFileLock(sopId: string): void {
  try {
    const locks = readLocks().filter(id => id !== sopId);
    if (locks.length > 0) writeFileSync(SOP_LOCK_FILE, locks.join('\n'), 'utf-8');
    else if (existsSync(SOP_LOCK_FILE)) unlinkSync(SOP_LOCK_FILE);
  } catch { logger.warn('SOP', 'Failed to release file lock'); }
}

function readLocks(): string[] {
  try {
    if (!existsSync(SOP_LOCK_FILE)) return [];
    return readFileSync(SOP_LOCK_FILE, 'utf-8').split('\n').filter(Boolean);
  } catch { return []; }
}

async function logEvent(department: string, message: string, type: Log['type'] = 'info', color = 'teal'): Promise<void> {
  try {
    await addLog({
      timestamp: new Date().toTimeString().slice(0, 8),
      department,
      message,
      type,
      color,
    });
  } catch { logger.warn('SOP', 'logEvent failed'); }
}

function extractOutput(text: string): string {
  const lines = text.split('\n').filter(l => l.trim());
  const resultLines = lines.filter(l =>
    !l.toLowerCase().includes('step') &&
    !l.toLowerCase().includes('thinking') &&
    !l.toLowerCase().includes('wait')
  );
  return resultLines.slice(0, 5).join('\n') || text.slice(0, 1000);
}

async function executeStepWithAI(
  action: string,
  sopName: string,
  departmentId: string,
  stepOrder: number,
  totalSteps: number,
  context: string,
  tools: string[],
  timeout: number,
  sopId: string
): Promise<{ success: boolean; output?: string; error?: string }> {
  const configuredProviders = ['anthropic', 'openai', 'gemini'];
  const ctx = packContext(`Execute step ${stepOrder} of SOP "${sopName}"`);
  const systemPrompt = `${ctx.system || ''}

You are an AI executing a specific step in the SOP "${sopName}" (${departmentId} department).
Current step ${stepOrder}/${totalSteps}: ${action}

You have access to these tools: ${tools.join(', ') || 'none'}
Previous steps context: ${context}

Execute this step now. Be concise. Return the result or decision.`;

  const userPrompt = `Execute Step ${stepOrder}: ${action}\n\nContext: ${context || 'No prior context'}`;

  for (const provider of configuredProviders) {
    try {
      const response = await Promise.race([
        generate(userPrompt, systemPrompt, 'claude-sonnet-5', provider),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Step timed out after ${timeout}s`)), timeout * 1000)
        ),
      ]);
      const output = extractOutput(response.content);
      return { success: true, output };
    } catch (err: any) {
      if (provider === configuredProviders[configuredProviders.length - 1]) {
        return { success: false, error: `All providers failed. Last: ${err.message || 'Unknown error'}` };
      }
      await logEvent(departmentId, `SOP "${sopName}" step ${stepOrder}: ${provider} failed, trying next provider`, 'warning', 'amber');
      await delay(1000);
    }
  }
  return { success: false, error: 'No AI provider available' };
}

export async function runSop(sopId: string): Promise<SopExecution | null> {
  const diskCheck = checkDiskSpace();
  if (!diskCheck.ok) {
    await logEvent('System', `Cannot run SOP #${sopId}: ${diskCheck.error}`, 'error', 'rose');
    return null;
  }

  const sop = getSop(sopId);
  if (!sop) return null;
  if (!sop.enabled) return null;
  if (isSopRunning(sopId) || !acquireFileLock(sopId)) return null;

  setSopRunning(sopId, true);
  const execution = createExecution(sop);
  let contextLog = '';
  const startTime = Date.now();

  await logEvent(sop.departmentId, `SOP "${sop.name}" started (${sop.steps.length} steps)`, 'info', 'teal');

  try {
    for (const step of sop.steps) {
      if (Date.now() - startTime > MAX_EXECUTION_MS) {
        const msg = `SOP "${sop.name}" exceeded max execution time (30 min)`;
        updateExecution(execution.id, {
          status: 'failed', error: msg, completedAt: new Date().toISOString(),
        });
        await logEvent(sop.departmentId, msg, 'error', 'rose');
        break;
      }

      const stepIdx = step.order - 1;
      const startedResult: SopStepResult = {
        order: step.order, action: step.action, status: 'running',
        startedAt: new Date().toISOString(), retries: 0,
      };
      updateExecutionStep(execution.id, stepIdx, startedResult);

      let lastError: string | undefined;
      let success = false;
      let output: string | undefined;

      for (let attempt = 0; attempt <= step.retryCount; attempt++) {
        const result = await executeStepWithAI(
          step.action, sop.name, sop.departmentId,
          step.order, sop.steps.length, contextLog,
          step.tools, step.timeout, sop.id
        );

        if (result.success) {
          success = true;
          output = result.output;
          contextLog += `\n[Step ${step.order}] ${step.action}: ${result.output || 'Done'}`;
          break;
        } else {
          lastError = result.error;
          if (attempt < step.retryCount) {
            await delay(Math.min(1000 * Math.pow(2, attempt), 30000));
          }
        }
      }

      const completedResult: SopStepResult = {
        order: step.order, action: step.action,
        status: success ? 'success' : 'failed',
        startedAt: startedResult.startedAt,
        completedAt: new Date().toISOString(),
        output, error: success ? undefined : lastError, retries: step.retryCount,
      };
      updateExecutionStep(execution.id, stepIdx, completedResult);

      if (step.condition) {
        const conditionMet = evaluateCondition(step.condition, output || '', execution.stepResults);
        if (!conditionMet) {
          updateExecution(execution.id, {
            currentStep: step.order, status: 'completed', completedAt: new Date().toISOString(),
          });
          setSopRunning(sopId, false);
          releaseFileLock(sopId);
          await logEvent(sop.departmentId, `SOP "${sop.name}": condition "${step.condition}" not met, skipping remaining steps`, 'info', 'amber');
          return getExecutionSafe(execution.id);
        }
      }

      if (!success) {
        const msg = lastError || `Step ${step.order} failed after ${step.retryCount + 1} attempts`;
        updateExecution(execution.id, {
          currentStep: step.order, status: 'failed', error: msg, completedAt: new Date().toISOString(),
        });
        await logEvent(sop.departmentId, `SOP "${sop.name}" failed at step ${step.order}: ${msg}`, 'error', 'rose');
        setSopRunning(sopId, false);
        releaseFileLock(sopId);
        return getExecutionSafe(execution.id);
      }

      updateExecution(execution.id, { currentStep: step.order });
    }

    if (execution.status !== 'failed') {
      updateExecution(execution.id, {
        status: 'completed', completedAt: new Date().toISOString(), currentStep: execution.totalSteps,
      });
      await logEvent(sop.departmentId, `SOP "${sop.name}" completed (${execution.totalSteps} steps, ${Math.round((Date.now() - startTime) / 1000)}s)`, 'info', 'teal');
    }
  } catch (err: any) {
    const msg = err.message || 'Unexpected engine error';
    updateExecution(execution.id, { status: 'failed', error: msg, completedAt: new Date().toISOString() });
    await logEvent(sop.departmentId, `SOP "${sop.name}" crashed: ${msg}`, 'error', 'rose');
  }

  setSopRunning(sopId, false);
  releaseFileLock(sopId);
  return getExecutionSafe(execution.id);
}

function updateExecutionStep(execId: string, stepIdx: number, result: SopStepResult): void {
  const exec = getExecutionSafe(execId);
  if (!exec) return;
  const steps = [...exec.stepResults];
  steps[stepIdx] = result;
  updateExecution(execId, { stepResults: steps });
}

function getExecutionSafe(id: string): SopExecution | null {
  return getExecution(id) || null;
}

export async function runAllEnabledSops(): Promise<SopExecution[]> {
  const allSops = getAllSops();
  const results: SopExecution[] = [];
  for (const sop of allSops) {
    if (sop.enabled && sop.trigger.type === 'manual') {
      try {
        const result = await runSop(sop.id);
        if (result) results.push(result);
      } catch (e) {
        logger.error(`Failed to run SOP "${sop.name}":`, e);
      }
    }
  }
  return results;
}

export function recoverOrphanedExecutions(): void {
  const execs = getAllExecutions();
  const now = new Date();
  for (const exec of execs) {
    if (exec.status === 'running') {
      const startedAt = new Date(exec.startedAt).getTime();
      if (now.getTime() - startedAt > FIVE_MINUTES_MS) {
        updateExecution(exec.id, {
          status: 'failed',
          error: 'Execution orphaned by server restart — automatically marked as failed',
          completedAt: now.toISOString(),
        });
        logger.warn('SOP', `Recovered orphaned execution: ${exec.sopName} (${exec.id})`);
      }
    }
  }
}

let schedulerInterval: ReturnType<typeof setInterval> | null = null;

export function startSopScheduler(): void {
  recoverOrphanedExecutions();
  releaseAllOrphanedLocks();

  if (schedulerInterval) return;
  schedulerInterval = setInterval(async () => {
    const allSops = getAllSops();
    const now = new Date();
    const dayOfWeek = now.getUTCDay();
    const dayOfMonth = now.getUTCDate();

    for (const sop of allSops) {
      if (!sop.enabled || sop.trigger.type !== 'schedule') continue;
      if (!sop.trigger.value) continue;
      if (isSopRunning(sop.id)) continue;

      try {
        if (cronMatches(sop.trigger.value, now)) {
          if (!acquireFileLock(`schedule-${sop.id}`)) continue;
          runSop(sop.id).finally(() => {
            releaseFileLock(`schedule-${sop.id}`);
          }).catch(e => {
            logger.error(`Auto-SOP "${sop.name}" failed:`, e);
          });
        }
      } catch { logger.error('SOP', 'Auto-SOP scheduler iteration failed'); }
    }
  }, MINUTE_MS);
  logger.info('SOP', 'Scheduler started (checking every 60s, orphan recovery active)');
}

function releaseAllOrphanedLocks(): void {
  try {
    if (existsSync(SOP_LOCK_FILE)) {
      const locks = readLocks();
      if (locks.length > 0) {
        unlinkSync(SOP_LOCK_FILE);
        logger.info('SOP', `Released ${locks.length} orphaned SOP lock(s) from previous session`);
      }
    }
  } catch { logger.warn('SOP', 'Failed to release orphaned locks'); }
}

// Exported for testing — these are pure logic functions
export function extractNumber(ctx: string, varName: string): number {
  const cleanVar = varName.replace(/[^a-zA-Z_]/g, '');
  const pattern = new RegExp(`${cleanVar}[\\s:]*[$]?([\\d,.]+)`, 'i');
  const match = ctx.match(pattern);
  if (match) return parseFloat(match[1].replace(/,/g, ''));
  const fallback = ctx.match(/([\d.]+)/);
  return fallback ? parseFloat(fallback[1]) : NaN;
}

export function cronMatches(expression: string, now: Date): boolean {
  const parts = expression.split(' ');
  if (parts.length < 5) return false;

  const [min, hour, dom, month, dow] = parts;
  const currentMinute = now.getUTCMinutes();
  const currentHour = now.getUTCHours();
  const currentDom = now.getUTCDate();
  const currentMonth = now.getUTCMonth() + 1;
  const currentDow = now.getUTCDay();

  return (
    cronMatch(min, currentMinute) &&
    cronMatch(hour, currentHour) &&
    cronMatch(dom, currentDom) &&
    cronMatch(month, currentMonth) &&
    cronMatch(dow, currentDow)
  );
}

export function evaluateCondition(condition: string, aiOutput: string, stepResults: SopStepResult[]): boolean {
  const ctxLower = (aiOutput || '').toLowerCase();
  const condLower = condition.toLowerCase().trim();

  if (condLower.includes('true') && !condLower.includes('false')) return true;
  if (condLower === 'false' || condLower === 'false') return false;

  if (condLower.includes('&&') || condLower.includes('and ')) {
    const parts = condLower.split(/&&|and /g).map(s => s.trim());
    return parts.every(p => evaluateSimple(p, ctxLower));
  }
  if (condLower.includes('||') || condLower.includes(' or ')) {
    const parts = condLower.split(/\|\|| or /g).map(s => s.trim());
    return parts.some(p => evaluateSimple(p, ctxLower));
  }

  return evaluateSimple(condLower, ctxLower);
}

// ─── Helper functions (used by engine internals) ───

function evaluateSimple(cond: string, ctx: string): boolean {
  if (cond.includes('>=')) {
    const [varPart, numPart] = cond.split('>=').map(s => s.trim());
    const val = extractNumber(ctx, varPart);
    const threshold = parseFloat(numPart);
    return !isNaN(val) && !isNaN(threshold) && val >= threshold;
  }
  if (cond.includes('<=')) {
    const [varPart, numPart] = cond.split('<=').map(s => s.trim());
    const val = extractNumber(ctx, varPart);
    const threshold = parseFloat(numPart);
    return !isNaN(val) && !isNaN(threshold) && val <= threshold;
  }
  if (cond.includes('>')) {
    const [varPart, numPart] = cond.split('>').map(s => s.trim());
    const val = extractNumber(ctx, varPart);
    const threshold = parseFloat(numPart);
    return !isNaN(val) && !isNaN(threshold) && val > threshold;
  }
  if (cond.includes('<')) {
    const [varPart, numPart] = cond.split('<').map(s => s.trim());
    const val = extractNumber(ctx, varPart);
    const threshold = parseFloat(numPart);
    return !isNaN(val) && !isNaN(threshold) && val < threshold;
  }
  if (cond.includes('===') || cond.includes('==')) {
    const parts = cond.split(/===|==/).map(s => s.trim().replace(/['"]/g, ''));
    return ctx.includes(parts[1]?.toLowerCase() || '');
  }
  if (cond.includes('!=')) {
    const parts = cond.split('!=').map(s => s.trim().replace(/['"]/g, ''));
    return !ctx.includes(parts[1]?.toLowerCase() || '');
  }
  if (cond.startsWith('!')) {
    return !ctx.includes(cond.slice(1).trim());
  }
  return ctx.includes(cond);
}

function cronMatch(pattern: string, value: number): boolean {
  if (pattern === '*') return true;
  if (pattern.startsWith('*/')) {
    const step = parseInt(pattern.slice(2), 10);
    return step > 0 && value % step === 0;
  }
  if (pattern.includes('/')) {
    const [base, step] = pattern.split('/').map(Number);
    return !isNaN(base) && !isNaN(step) && value >= base && value % step === base % step;
  }
  if (pattern.includes('-')) {
    const [lo, hi] = pattern.split('-').map(Number);
    return !isNaN(lo) && !isNaN(hi) && value >= lo && value <= hi;
  }
  if (pattern.includes(',')) {
    return pattern.split(',').map(Number).includes(value);
  }
  return parseInt(pattern, 10) === value;
}
