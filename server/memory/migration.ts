import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { logger } from '../observability/logger';
import { getSubDir } from '../config';

const DATA_DIR = getSubDir('memory');
const VERSION_PATH = join(DATA_DIR, 'memory-schema.json');

const CURRENT_VERSION = 1;

interface SchemaMeta {
  version: number;
  upgradedAt: string | null;
}

function log(level: string, msg: string) {
  const ts = new Date().toISOString();
  logger.error('memory-migration', `[${ts}] [${level}] ${msg}`);
}

function readMeta(): SchemaMeta {
  if (!existsSync(VERSION_PATH)) {
    return { version: 0, upgradedAt: null };
  }
  try {
    const raw = readFileSync(VERSION_PATH, 'utf-8').trim();
    if (!raw) return { version: 0, upgradedAt: null };
    return JSON.parse(raw);
  } catch {
    return { version: 0, upgradedAt: null };
  }
}

function writeMeta(meta: SchemaMeta): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(VERSION_PATH, JSON.stringify(meta, null, 2), 'utf-8');
}

const EPISODIC_INDEX_PATH = join(DATA_DIR, 'memory-episodic-index.json');
const SEMANTIC_PATH = join(DATA_DIR, 'memory-semantic.json');
const WORKING_PATH = join(DATA_DIR, 'memory-working.json');

function migrateV0ToV1(): boolean {
  let changed = false;

  if (existsSync(EPISODIC_INDEX_PATH)) {
    try {
      const raw = readFileSync(EPISODIC_INDEX_PATH, 'utf-8').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.episodes)) {
          writeFileSync(EPISODIC_INDEX_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
          log('INFO', 'Re-formatted episodic index (v0→v1)');
          changed = true;
        }
      }
    } catch (err) {
      log('WARN', 'Episodic index migration skipped (corrupt)');
    }
  }

  if (existsSync(SEMANTIC_PATH)) {
    try {
      const raw = readFileSync(SEMANTIC_PATH, 'utf-8').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          writeFileSync(SEMANTIC_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
          log('INFO', 'Re-formatted semantic store (v0→v1)');
          changed = true;
        }
      }
    } catch (err) {
      log('WARN', 'Semantic store migration skipped (corrupt)');
    }
  }

  if (existsSync(WORKING_PATH)) {
    try {
      const raw = readFileSync(WORKING_PATH, 'utf-8').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          writeFileSync(WORKING_PATH, JSON.stringify(parsed, null, 2), 'utf-8');
          log('INFO', 'Re-formatted working store (v0→v1)');
          changed = true;
        }
      }
    } catch (err) {
      log('WARN', 'Working store migration skipped (corrupt)');
    }
  }

  return changed;
}

const MIGRATIONS: Record<number, () => boolean> = {
  1: migrateV0ToV1,
};

export function runMigrations(): void {
  const meta = readMeta();

  if (meta.version >= CURRENT_VERSION) {
    return;
  }

  log('INFO', `Schema at version ${meta.version}, migrating to ${CURRENT_VERSION}`);

  for (let v = meta.version + 1; v <= CURRENT_VERSION; v++) {
    const fn = MIGRATIONS[v];
    if (fn) {
      log('INFO', `Running migration v${v - 1} → v${v}`);
      try {
        fn();
        log('INFO', `Migration v${v - 1} → v${v} completed`);
      } catch (err) {
        log('ERROR', `Migration v${v - 1} → v${v} failed: ${err instanceof Error ? err.message : String(err)}`);
        writeMeta({ version: meta.version, upgradedAt: null });
        return;
      }
    }
  }

  writeMeta({ version: CURRENT_VERSION, upgradedAt: new Date().toISOString() });
  log('INFO', `Schema upgraded to version ${CURRENT_VERSION}`);
}
