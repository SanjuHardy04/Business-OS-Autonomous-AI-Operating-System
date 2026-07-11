import { logger } from '../observability/logger';
import { calculateAllAgentScores, scanForCollisions } from './engine';
import { getConfig, updateProfile, getAllProfiles } from './store';
import type { ScenarioWarning } from './types';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('accountability-sub', `[${ts}] [${level}] ${msg}${extraStr}`);
}

let intervalHandle: ReturnType<typeof setInterval> | null = null;
let isRunning = false;
let paused = false;

export function isPaused(): boolean { return paused; }

export function pauseScheduler(): void {
  paused = true;
  log('WARN', 'Scheduler paused — flood protection active');
}

export function unpauseScheduler(): void {
  paused = false;
  log('INFO', 'Scheduler unpaused');
}

export async function handleEvent(event: { type: string; source: string; payload: Record<string, unknown> }): Promise<void> {
  try {
    const { type } = event;

    if (type.startsWith('approval.') || type.startsWith('agent.action_') || type === 'incident.reported') {
      log('DEBUG', `Event received: ${type} — queuing score recalculation`);
    }
  } catch (err) {
    log('ERROR', `Failed to handle event ${event.type}`, { error: err instanceof Error ? err.message : 'Unknown' });
  }
}

async function runScheduledCalculation(): Promise<void> {
  if (isRunning) return;
  if (paused) {
    log('DEBUG', 'Scheduler is paused — skipping calculation cycle');
    return;
  }

  isRunning = true;
  try {
    const profiles = getAllProfiles();
    const floodProfiles = profiles.filter(p => {
      const last = p.scoreHistory[p.scoreHistory.length - 1];
      return last?.scoreWarnings?.some((w: ScenarioWarning) => w.type === 'flood');
    });
    if (floodProfiles.length > 0) {
      paused = true;
      log('WARN', `Auto-paused: ${floodProfiles.length} agent(s) with flood detected`);
    }

    const spiralProfiles = profiles.filter(p => {
      const last = p.scoreHistory[p.scoreHistory.length - 1];
      return last?.scoreWarnings?.some((w: ScenarioWarning) => w.type === 'death_spiral');
    });
    for (const sp of spiralProfiles) {
      await updateProfile(sp.agentId, { frozen: true } as any);
      log('WARN', `Frozen agent ${sp.agentName} due to death spiral`);
    }

    if (!paused) {
      const result = await calculateAllAgentScores();
      if (result.calculated > 0) {
        log('INFO', `Scheduled calculation: ${result.calculated} scores updated, ${result.errors} errors`);
      }
    }

    const collisions = scanForCollisions();
    if (collisions.length > 0) {
      log('WARN', `Collision scan: ${collisions.length} collision(s) detected`, { collisions: collisions.map(c => c.message) });
    }
  } catch (err) {
    log('ERROR', 'Scheduled calculation failed', { error: err instanceof Error ? err.message : 'Unknown' });
  } finally {
    isRunning = false;
  }
}

export function startScheduler(): void {
  if (intervalHandle) return;
  paused = false;
  const config = getConfig();
  intervalHandle = setInterval(runScheduledCalculation, config.calculationIntervalMs);
  log('INFO', `Scheduler started — interval: ${config.calculationIntervalMs}ms`);
  runScheduledCalculation().catch(e => logger.error('accountability-sub', 'Scheduled calculation failed', { error: (e as Error)?.message }));
}

export function stopScheduler(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
    paused = false;
    log('INFO', 'Scheduler stopped');
  }
}

export async function runImmediateCalculation(): Promise<{ calculated: number; errors: number }> {
  if (paused) {
    log('WARN', 'Scheduler is paused — immediate calculation still runs');
  }
  const result = await calculateAllAgentScores();
  const collisions = scanForCollisions();
  if (collisions.length > 0) {
    log('WARN', `Collision scan: ${collisions.length} collision(s) detected`);
  }
  return result;
}

export function isSchedulerRunning(): boolean {
  return intervalHandle !== null;
}
