import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { homedir } from 'os';
import { BaseFileStore } from '../BaseFileStore';

interface TestItem {
  id: string;
  value: string;
}

const TEST_DIR = join(homedir(), '.business-os-test-basestore');

class TestStore extends BaseFileStore<TestItem[]> {
  constructor() {
    super({
      domain: 'TEST',
      fileName: 'test-items.json',
      dataDir: TEST_DIR,
    });
  }

  createDefault(): TestItem[] {
    return [];
  }

  getAll(): TestItem[] {
    const raw = this.getRaw();
    return raw ?? [];
  }

  getById(id: string): TestItem | undefined {
    return this.getAll().find(item => item.id === id);
  }

  add(item: TestItem): boolean {
    const items = this.getAll();
    items.push(item);
    return this.doAtomicWrite(items);
  }

  async addAsync(item: TestItem): Promise<boolean> {
    const items = this.getAll();
    items.push(item);
    return this.doWriteWithMutex(items);
  }

  remove(id: string): boolean {
    const items = this.getAll().filter(item => item.id !== id);
    return this.doAtomicWrite(items);
  }

  corruptFile(): void {
    writeFileSync(this.filePath, '{invalid json!!!', 'utf-8');
    this.invalidateCache();
  }

  deleteFile(): void {
    try { rmSync(this.filePath); } catch {}
    this.invalidateCache();
  }

  readRawFile(): string | null {
    if (!existsSync(this.filePath)) return null;
    return readFileSync(this.filePath, 'utf-8');
  }

  fileExists(): boolean {
    return existsSync(this.filePath);
  }
}

describe('BaseFileStore', () => {
  let store: TestStore;

  beforeAll(() => {
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  beforeEach(() => {
    store = new TestStore();
    store.reset(false);
    store.invalidateCache();
  });

  test('happy path: write then read returns same data', () => {
    const ok = store.add({ id: '1', value: 'hello' });
    expect(ok).toBe(true);

    store.invalidateCache();
    const all = store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe('1');
    expect(all[0].value).toBe('hello');
  });

  test('file is written atomically (no .tmp left behind)', () => {
    store.add({ id: '1', value: 'atomic' });
    const tmpPath = join(TEST_DIR, 'test-items.json.tmp');
    expect(existsSync(tmpPath)).toBe(false);
  });

  test('backup is created on second write (first write has no prior file)', () => {
    store.add({ id: '1', value: 'first' });
    store.add({ id: '2', value: 'second' });
    store.add({ id: '3', value: 'third' });

    const backupPath = join(TEST_DIR, 'test-items.json.bak');
    expect(existsSync(backupPath)).toBe(true);

    const backupContent = readFileSync(backupPath, 'utf-8');
    const parsed = JSON.parse(backupContent);
    expect(parsed).toHaveLength(2);
  });

  test('recovers from corrupt file using backup', () => {
    store.add({ id: '1', value: 'safe' });
    store.add({ id: '2', value: 'data' });
    store.add({ id: '3', value: 'extra' });

    store.corruptFile();
    store.invalidateCache();

    const all = store.getAll();
    expect(all).toHaveLength(2);
    expect(all[0].value).toBe('safe');
    expect(all[1].value).toBe('data');
  });

  test('recovers from deleted file using defaults', () => {
    store.add({ id: '1', value: 'gone' });
    store.deleteFile();
    store.invalidateCache();

    const all = store.getAll();
    expect(all).toEqual([]);
  });

  test('cache returns data without reading disk', () => {
    store.add({ id: '1', value: 'cached' });

    const raw = store.readRawFile();
    expect(raw).not.toBeNull();

    writeFileSync(join(TEST_DIR, 'test-items.json'), JSON.stringify([{ id: '2', value: 'tampered' }]), 'utf-8');

    const cached = store.getAll();
    expect(cached).toHaveLength(1);
    expect(cached[0].value).toBe('cached');
  });

  test('invalidateCache forces re-read from disk', () => {
    store.add({ id: '1', value: 'original' });

    writeFileSync(join(TEST_DIR, 'test-items.json'), JSON.stringify([{ id: '2', value: 'modified' }]), 'utf-8');

    store.invalidateCache();
    const all = store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].value).toBe('modified');
  });

  test('reset archives the file', () => {
    store.add({ id: '1', value: 'to-reset' });
    expect(store.fileExists()).toBe(true);

    store = new TestStore();
    store.reset(true);
    expect(store.fileExists()).toBe(false);
  });

  test('async mutex: 10 concurrent writes all survive', async () => {
    const promises: Promise<boolean>[] = [];
    for (let i = 0; i < 10; i++) {
      promises.push(store.addAsync({ id: `${i}`, value: `concurrent-${i}` }));
    }
    const results = await Promise.all(promises);
    expect(results.every(r => r === true)).toBe(true);

    store.invalidateCache();
    const all = store.getAll();
    expect(all).toHaveLength(10);
  });

  test('health returns correct metadata', () => {
    store.add({ id: '1', value: 'health-check' });
    const h = store.health();
    expect(h.ok).toBe(true);
    expect(h.exists).toBe(true);
    expect(h.writeCount).toBeGreaterThanOrEqual(1);
  });
});
