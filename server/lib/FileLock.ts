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

export function withFileLockSync<T>(filePath: string, fn: () => T): T {
  // Synchronous acquisition - spin until available (for short JSONL appends)
  const { writeFileSync, unlinkSync, existsSync, mkdirSync } = require('fs');
  const { dirname } = require('path');
  const lockPath = filePath + '.lock';
  const dir = dirname(filePath);
  
  // Ensure directory exists
  try { mkdirSync(dir, { recursive: true }); } catch {}
  
  while (true) {
    try {
      if (!existsSync(lockPath)) {
        writeFileSync(lockPath, String(process.pid), 'utf-8');
        break;
      }
    } catch {
      // Lock exists or race, wait a bit
    }
    // Spin briefly
    for (let i = 0; i < 10000; i++) {}
  }
  try {
    return fn();
  } finally {
    try { unlinkSync(lockPath); } catch {}
  }
}
