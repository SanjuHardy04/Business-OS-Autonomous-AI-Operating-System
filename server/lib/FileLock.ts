import { MultiFileMutex } from './BaseFileStore';

const mutex = new MultiFileMutex();

export async function withFileLock<T>(filePath: string, fn: () => T): Promise<T> {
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
