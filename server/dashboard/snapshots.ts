import { logger } from '../observability/logger';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'fs';
import { join } from 'path';
import { gzipSync, gunzipSync } from 'zlib';
import { getSubDir } from '../config';
import { withFileLock } from '../lib/FileLock';
import type { DashboardSummary } from './types';

const SNAPSHOT_FILE = 'dashboard-snapshots.jsonl';
const MAX_LINES = 10_000;
const ROTATE_AT = 10_000;

function dataDir(): string {
  return getSubDir('data');
}

function filePath(): string {
  return join(dataDir(), SNAPSHOT_FILE);
}

function checkDiskSpace(dir: string): number {
  try {
    const { execSync } = require('child_process');
    const output = execSync(`df --output=avail "${dir}" 2>/dev/null || echo 0`).toString().trim();
    const lines = output.split('\n');
    const availKb = parseInt(lines[lines.length - 1], 10);
    return isNaN(availKb) ? 0 : availKb * 1024;
  } catch {
    return -1;
  }
}

function countLines(fp: string): number {
  try {
    const content = readFileSync(fp, 'utf-8');
    return content.trim().split('\n').filter(Boolean).length;
  } catch {
    return 0;
  }
}

function rotate(fp: string, keep: number): void {
  try {
    const content = readFileSync(fp, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    const toKeep = lines.slice(-keep);
    const toArchive = lines.slice(0, -keep);
    if (toArchive.length > 0) {
      const archiveName = `${fp}.${Date.now()}.gz`;
      const compressed = gzipSync(JSON.stringify(toArchive));
      writeFileSync(archiveName, compressed);
    }
    withFileLock(fp, () => {
      writeFileSync(fp, toKeep.join('\n') + '\n');
    }).catch(e => logger.warn('[SNAPSHOT] Lock-based file write failed', (e as Error)?.message));
  } catch {
    // non-blocking
  }
}

export async function writeSnapshot(summary: DashboardSummary): Promise<void> {
  const fp = filePath();
  await withFileLock(fp, async () => {
    try {
      const free = checkDiskSpace(dataDir());
      if (free > 0 && free < 100 * 1024 * 1024) {
        logger.warn('dashboard', 'Low disk space, skipping snapshot');
        return;
      }
      const line = JSON.stringify(summary) + '\n';
      const tmpFile = fp + '.tmp';
      const existing = existsSync(fp) ? readFileSync(fp, 'utf-8') : '';
      writeFileSync(tmpFile, existing + line);
      renameSync(tmpFile, fp);
      const count = countLines(fp);
      if (count > ROTATE_AT) {
        rotate(fp, MAX_LINES);
      }
    } catch {
      // non-blocking
    }
  });
}

export function readRecentSnapshots(count: number): DashboardSummary[] {
  const fp = filePath();
  if (!existsSync(fp)) return [];
  try {
    const content = readFileSync(fp, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    return lines.slice(-count).map(l => {
      try {
        return JSON.parse(l) as DashboardSummary;
      } catch {
        return null;
      }
    }).filter(Boolean) as DashboardSummary[];
  } catch {
    return [];
  }
}
