import type { MultiFileMutex as MultiFileMutexType } from './BaseFileStore';

let _mutex: MultiFileMutexType | null = null;
async function getMutex(): Promise<MultiFileMutexType> {
  if (!_mutex) {
    const { MultiFileMutex } = await import('./BaseFileStore');
    _mutex = new MultiFileMutex();
  }
  return _mutex!;
}

export async function withFileLock<T>(filePath: string, fn: () => T): Promise<T> {
  const mutex = await getMutex();
  await mutex.acquire(filePath);
  try {
    return fn();
  } finally {
    mutex.release(filePath);
  }
}

export function withFileLockSync<T>(filePath: string, fn: () => T, maxSpinMs = 30000): T {
  const { writeFileSync, unlinkSync, existsSync, mkdirSync, statSync } = require('fs');
  const { dirname } = require('path');
  const lockPath = filePath + '.lock';
  const dir = dirname(filePath);
  
  try { mkdirSync(dir, { recursive: true }); } catch {}

  const start = Date.now();
  let locked = false;

  while (!locked) {
    if (!existsSync(lockPath)) {
      try {
        writeFileSync(lockPath, String(process.pid), 'utf-8');
        locked = true;
        break;
      } catch { /* race, retry */ }
    }

    // Stale lock detection — if lock file is older than 10s, remove it
    if (existsSync(lockPath)) {
      try {
        const age = Date.now() - statSync(lockPath).mtimeMs;
        if (age > 10_000) {
          try { unlinkSync(lockPath); } catch {}
        }
      } catch { /* race */ }
    }

    if (Date.now() - start > maxSpinMs) {
      // Hard timeout — break the lock and proceed
      try { unlinkSync(lockPath); } catch {}
      try {
        writeFileSync(lockPath, String(process.pid), 'utf-8');
        locked = true;
        break;
      } catch { throw new Error(`Could not acquire lock for ${filePath} after ${maxSpinMs}ms`); }
    }

    for (let i = 0; i < 10000; i++) {}
  }

  try {
    return fn();
  } finally {
    try { unlinkSync(lockPath); } catch {}
  }
}
