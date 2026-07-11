import { logger } from './logger';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from 'fs';
import { join } from 'path';
import { withFileLock } from '../lib/FileLock';

let walDirPath: string | null = null;
let walInitialized = false;

export function initWal(baseDir: string): void {
  walDirPath = join(baseDir, 'wal');
  try {
    if (!existsSync(walDirPath)) mkdirSync(walDirPath, { recursive: true });
    walInitialized = true;
  } catch {
    walInitialized = false;
  }
}

export function appendWal(spanJson: string): void {
  if (!walInitialized || !walDirPath) return;
  const date = new Date().toISOString().slice(0, 10);
  const path = join(walDirPath, `wal-${date}.jsonl`);
  try {
    withFileLock(path, () => {
      appendFileSync(path, spanJson + '\n', 'utf-8');
    }).catch(e => logger.warn('wal', 'Lock-based append failed', { error: (e as Error)?.message }));
  } catch { logger.warn('wal', 'Failed to append WAL entry'); }
}

export function resetWal(): void {
  walDirPath = null;
  walInitialized = false;
}

export function readAndClearWal(): string[] {
  if (!walDirPath || !existsSync(walDirPath)) return [];
  const entries: string[] = [];
  try {
    const files = readdirSync(walDirPath).filter(f => f.startsWith('wal-') && f.endsWith('.jsonl'));
    for (const file of files) {
      const fp = join(walDirPath, file);
      try {
        const content = readFileSync(fp, 'utf-8');
        for (const line of content.split('\n').filter(Boolean)) {
          entries.push(line);
        }
        unlinkSync(fp);
      } catch { /* best-effort per-file */ }
    }
  } catch { /* best-effort directory */ }
  return entries;
}
