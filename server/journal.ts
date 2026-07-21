import { appendFileSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, resolve, normalize, dirname } from 'path';
import { createHash } from 'crypto';
import { getSubDir } from './config';
import { logger } from './observability/logger';
import { withFileLock } from './lib/FileLock';

interface JournalEntry {
  t: string;
  f: string;
  c: string;
  h: string;
}

const JOURNAL_FILE = 'operations.jsonl';
const MAX_ENTRIES = 20000;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB max per restored file

function getJournalPath(): string {
  return join(getSubDir('data'), JOURNAL_FILE);
}

export function logDataWrite(relativePath: string, content: string): void {
  try {
    if (content.length > MAX_FILE_SIZE) return;
    const entry: JournalEntry = {
      t: new Date().toISOString(),
      f: relativePath.slice(0, 500),
      c: content,
      h: createHash('sha256').update(content).digest('hex').slice(0, 12),
    };
    withFileLock(getJournalPath(), () => {
      appendFileSync(getJournalPath(), JSON.stringify(entry) + '\n');
      }).catch(e => { if (logger && typeof logger.warn === 'function') logger.warn('[JOURNAL] Lock-based truncation failed', (e as Error)?.message); });
  } catch { if (logger && typeof logger.warn === 'function') logger.warn('JOURNAL', 'Failed to append entry'); }
}

export function getJournalStats(): { totalEntries: number; oldestEntry: string | null; newestEntry: string | null } {
  const path = getJournalPath();
  if (!existsSync(path)) return { totalEntries: 0, oldestEntry: null, newestEntry: null };
  const lines = readFileSync(path, 'utf-8').split('\n').filter(Boolean);
  if (lines.length === 0) return { totalEntries: 0, oldestEntry: null, newestEntry: null };
  try {
    const first = JSON.parse(lines[0]) as JournalEntry;
    const last = JSON.parse(lines[lines.length - 1]) as JournalEntry;
    return { totalEntries: lines.length, oldestEntry: first.t, newestEntry: last.t };
  } catch {
    return { totalEntries: lines.length, oldestEntry: null, newestEntry: null };
  }
}

export function getEntriesSince(timestamp: string): JournalEntry[] {
  const path = getJournalPath();
  if (!existsSync(path)) return [];

  const lines = readFileSync(path, 'utf-8').split('\n').filter(Boolean);
  const entries: JournalEntry[] = [];

  for (const line of lines) {
    try {
      const entry = JSON.parse(line) as JournalEntry;
      if (typeof entry.t !== 'string' || typeof entry.f !== 'string' || typeof entry.c !== 'string') continue;
      if (entry.t > timestamp) {
        entries.push(entry);
      }
    } catch { logger.warn('JOURNAL', 'Failed to parse journal line'); }
  }

  return entries;
}

export function getLatestPerFile(entries: JournalEntry[]): Map<string, JournalEntry> {
  const latest = new Map<string, JournalEntry>();
  for (const entry of entries) {
    if (!entry.f) continue;
    latest.set(entry.f, entry);
  }
  return latest;
}

export function replayJournalEntries(entries: JournalEntry[], dataDir: string): { filesRestored: number; errors: string[] } {
  const latest = getLatestPerFile(entries);
  const errors: string[] = [];
  let filesRestored = 0;
  const resolvedDataDir = resolve(dataDir);

  for (const [relativePath, entry] of latest) {
    try {
      const targetPath = resolve(join(dataDir, relativePath));
      const normalized = normalize(targetPath);

      if (!normalized.startsWith(resolvedDataDir)) {
        errors.push(`${relativePath}: blocked (path traversal)`);
        continue;
      }

      if (entry.c.length > MAX_FILE_SIZE) {
        errors.push(`${relativePath}: file too large (${entry.c.length} bytes)`);
        continue;
      }

      const dir = dirname(targetPath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

      writeFileSync(targetPath, entry.c, 'utf-8');
      filesRestored++;
    } catch (e: any) {
      errors.push(`${relativePath}: ${e.message}`);
    }
  }

  return { filesRestored, errors };
}

export function truncateJournal(): void {
  const path = getJournalPath();
  if (!existsSync(path)) return;

  try {
    const content = readFileSync(path, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    if (lines.length > MAX_ENTRIES) {
      withFileLock(path, () => {
        writeFileSync(path, lines.slice(-MAX_ENTRIES).join('\n') + '\n');
    }).catch(e => logger.warn('[JOURNAL] Lock-based append failed', (e as Error)?.message));
    }
  } catch { logger.warn('JOURNAL', 'Failed to compact truncated journal'); }
}
