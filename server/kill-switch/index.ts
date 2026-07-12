import { initStores, resetStores } from './store';
import { resetEngine } from './engine';
import { BUSINESS_OS_DIR, initDataDir } from '../config';
import { join } from 'path';
import { logger } from '../observability/logger';

const KILL_SWITCH_DIR = 'kill-switch';

let initialized = false;

export function initKillSwitch(dataDir?: string): void {
  if (initialized) return;
  const dir = dataDir ?? join(BUSINESS_OS_DIR, KILL_SWITCH_DIR);
  initDataDir();
  initStores(dir);
  initialized = true;
  logger.info('kill-switch', 'Kill Switch system initialized', { dataDir: dir });
}

export function shutdownKillSwitch(): void {
  if (!initialized) return;
  resetEngine();
  initialized = false;
  logger.info('kill-switch', 'Kill Switch system shut down');
}

export function resetKillSwitch(): void {
  resetStores();
  resetEngine();
  initialized = false;
  logger.info('kill-switch', 'Kill Switch system reset');
}

export { initialized };
