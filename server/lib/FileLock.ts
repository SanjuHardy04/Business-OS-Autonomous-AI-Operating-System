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
