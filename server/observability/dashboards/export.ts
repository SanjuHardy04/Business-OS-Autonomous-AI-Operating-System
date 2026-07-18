import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { logger } from '../logger';

const DASHBOARD_DIR = join(__dirname);

const DASHBOARD_FILES = [
  'system-overview.json',
  'traces.json',
  'alerts.json',
];

export function listAvailableDashboards(): string[] {
  return DASHBOARD_FILES.map(f => f.replace('.json', ''));
}

export function getDashboardJson(name: string): Record<string, unknown> | null {
  const filename = DASHBOARD_FILES.find(f => f.startsWith(name));
  if (!filename) return null;
  try {
    const content = readFileSync(join(DASHBOARD_DIR, filename), 'utf-8');
    return JSON.parse(content);
  } catch (e: any) {
    logger.error('dashboards', `Failed to read dashboard`, { name, error: e.message });
    return null;
  }
}

export function getAllDashboards(): Record<string, unknown>[] {
  const dashboards: Record<string, unknown>[] = [];
  for (const filename of DASHBOARD_FILES) {
    try {
      const content = readFileSync(join(DASHBOARD_DIR, filename), 'utf-8');
      dashboards.push(JSON.parse(content));
    } catch (e: any) {
      logger.warn('dashboards', `Failed to load dashboard ${filename}`, { error: e.message });
    }
  }
  return dashboards;
}

export function exportDashboardsToDir(outputDir: string): number {
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  let count = 0;
  for (const filename of DASHBOARD_FILES) {
    try {
      const content = readFileSync(join(DASHBOARD_DIR, filename), 'utf-8');
      const outPath = join(outputDir, filename);
      writeFileSync(outPath, content, 'utf-8');
      count++;
      logger.info('dashboards', `Exported dashboard`, { name: filename, path: outPath });
    } catch (e: any) {
      logger.error('dashboards', `Failed to export dashboard`, { name: filename, error: e.message });
    }
  }
  return count;
}
