import { existsSync, readFileSync, writeFileSync, renameSync } from 'fs';
import { join } from 'path';
import { gzipSync, gunzipSync } from 'zlib';
import { getSubDir } from '../config';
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
    writeFileSync(fp, toKeep.join('\n') + '\n');
  } catch {
    // non-blocking
  }
}

export function writeSnapshot(summary: DashboardSummary): void {
  try {
    const free = checkDiskSpace(dataDir());
    if (free > 0 && free < 100 * 1024 * 1024) {
      console.warn('[DASHBOARD] Low disk space, skipping snapshot');
      return;
    }
    const fp = filePath();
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

export function getSnapshotHealth(): { totalSnapshots: number; oldestTimestamp: string | null; newestTimestamp: string | null; fileSize: string } {
  const fp = filePath();
  if (!existsSync(fp)) {
    return { totalSnapshots: 0, oldestTimestamp: null, newestTimestamp: null, fileSize: '0 B' };
  }
  try {
    const content = readFileSync(fp, 'utf-8');
    const lines = content.trim().split('\n').filter(Boolean);
    const first = lines[0] ? JSON.parse(lines[0]) : null;
    const last = lines[lines.length - 1] ? JSON.parse(lines[lines.length - 1]) : null;
    const stat = require('fs').statSync(fp);
    const size = stat.size < 1024 ? `${stat.size} B` : stat.size < 1024 * 1024 ? `${(stat.size / 1024).toFixed(1)} KB` : `${(stat.size / (1024 * 1024)).toFixed(1)} MB`;
    return {
      totalSnapshots: lines.length,
      oldestTimestamp: first?.timestamp ?? null,
      newestTimestamp: last?.timestamp ?? null,
      fileSize: size,
    };
  } catch {
    return { totalSnapshots: 0, oldestTimestamp: null, newestTimestamp: null, fileSize: '0 B' };
  }
}
