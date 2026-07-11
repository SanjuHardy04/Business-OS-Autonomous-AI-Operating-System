import { mkdirSync, rmdirSync, existsSync, readFileSync, writeFileSync, statSync } from 'fs';
import { join } from 'path';
import { getSubDir } from '../config';

const LOCK_DIR = join(getSubDir('memory'), '.memory-lock');
const LOCK_FILE = join(LOCK_DIR, 'instance.lock');
const STALE_MS = 10_000;

let released = false;

function readPid(): number | null {
  try {
    const raw = readFileSync(LOCK_FILE, 'utf-8').trim();
    const pid = parseInt(raw, 10);
    return isNaN(pid) ? null : pid;
  } catch {
    return null;
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function acquireLock(): boolean {
  try {
    mkdirSync(LOCK_DIR, { recursive: true });
  } catch {
    return false;
  }

  const existing = readPid();
  if (existing !== null && existing !== process.pid) {
    const age = Date.now() - getLockMtime();
    if (age < STALE_MS && isAlive(existing)) {
      return false;
    }
    if (isAlive(existing)) {
      return false;
    }
  }

  try {
    writeFileSync(LOCK_FILE, String(process.pid), 'utf-8');
    return true;
  } catch {
    return false;
  }
}

function getLockMtime(): number {
  try {
    return statSync(LOCK_FILE).mtimeMs;
  } catch {
    return 0;
  }
}

export function releaseLock(): void {
  if (released) return;
  released = true;
  try {
    if (existsSync(LOCK_DIR)) {
      rmdirSync(LOCK_DIR, { recursive: true });
    }
  } catch {
    // Best-effort cleanup
  }
}

process.on('exit', releaseLock);
process.on('SIGINT', () => { releaseLock(); process.exit(0); });
process.on('SIGTERM', () => { releaseLock(); process.exit(0); });
