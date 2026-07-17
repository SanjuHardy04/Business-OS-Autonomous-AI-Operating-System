import { describe, test, expect } from 'bun:test';

const sampleWorkspace = (overrides = {}) => ({
  id: 'ws-1',
  name: 'Strategy Workspace',
  description: 'Team strategy documents',
  agents: ['ceo-ai', 'cfo-ai'],
  status: 'active' as const,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

const sampleFile = (overrides = {}) => ({
  id: 'f-1',
  workspaceId: 'ws-1',
  name: 'strategy.md',
  content: '# Strategy 2026',
  mimeType: 'text/plain',
  lockedBy: null,
  lockExpiresAt: null,
  version: 1,
  versions: [],
  createdBy: 'ceo-ai',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides,
});

const sampleVersion = (overrides = {}) => ({
  id: 'v-1',
  fileId: 'f-1',
  content: '# Strategy 2026',
  version: 1,
  updatedBy: 'ceo-ai',
  message: 'Initial version',
  timestamp: new Date().toISOString(),
  ...overrides,
});

describe('WorkspaceSchema', () => {
  test('validates a complete workspace', async () => {
    const { WorkspaceSchema } = await import('../agent-workspace');
    const ws = WorkspaceSchema.parse(sampleWorkspace());
    expect(ws.id).toBe('ws-1');
    expect(ws.name).toBe('Strategy Workspace');
    expect(ws.status).toBe('active');
  });

  test('applies defaults', async () => {
    const { WorkspaceSchema } = await import('../agent-workspace');
    const ws = WorkspaceSchema.parse({ id: 'ws-1', name: 'Test' });
    expect(ws.description).toBe('');
    expect(ws.agents).toEqual([]);
    expect(ws.status).toBe('active');
  });

  test('rejects empty name', async () => {
    const { WorkspaceSchema } = await import('../agent-workspace');
    expect(() => WorkspaceSchema.parse({ id: 'ws-1', name: '' })).toThrow();
  });
});

describe('WorkspaceFileSchema', () => {
  test('validates a complete file', async () => {
    const { WorkspaceFileSchema } = await import('../agent-workspace');
    const f = WorkspaceFileSchema.parse(sampleFile());
    expect(f.id).toBe('f-1');
    expect(f.name).toBe('strategy.md');
    expect(f.version).toBe(1);
  });

  test('applies defaults', async () => {
    const { WorkspaceFileSchema } = await import('../agent-workspace');
    const f = WorkspaceFileSchema.parse({ id: 'f-1', workspaceId: 'ws-1', name: 'doc.md', createdBy: 'ceo-ai' });
    expect(f.content).toBe('');
    expect(f.mimeType).toBe('text/plain');
    expect(f.version).toBe(1);
    expect(f.versions).toEqual([]);
    expect(f.lockedBy).toBeNull();
  });

  test('rejects empty name', async () => {
    const { WorkspaceFileSchema } = await import('../agent-workspace');
    expect(() => WorkspaceFileSchema.parse({ id: 'f-1', workspaceId: 'ws-1', name: '', createdBy: 'ceo-ai' })).toThrow();
  });
});

describe('FileVersionSchema', () => {
  test('validates a version', async () => {
    const { FileVersionSchema } = await import('../agent-workspace');
    const v = FileVersionSchema.parse(sampleVersion());
    expect(v.version).toBe(1);
    expect(v.content).toBe('# Strategy 2026');
  });

  test('applies defaults', async () => {
    const { FileVersionSchema } = await import('../agent-workspace');
    const v = FileVersionSchema.parse({ id: 'v-1', fileId: 'f-1', content: 'hi', version: 1, updatedBy: 'ceo-ai', timestamp: new Date().toISOString() });
    expect(v.message).toBe('');
  });
});

describe('WorkspaceConfigSchema', () => {
  test('applies defaults', async () => {
    const { WorkspaceConfigSchema } = await import('../agent-workspace');
    const cfg = WorkspaceConfigSchema.parse({});
    expect(cfg.maxFileSize).toBe(1_048_576);
    expect(cfg.maxVersionsPerFile).toBe(20);
    expect(cfg.lockTimeout).toBe(300_000);
    expect(cfg.autoUnlock).toBe(true);
  });

  test('accepts custom values', async () => {
    const { WorkspaceConfigSchema } = await import('../agent-workspace');
    const cfg = WorkspaceConfigSchema.parse({ maxVersionsPerFile: 5, lockTimeout: 60000 });
    expect(cfg.maxVersionsPerFile).toBe(5);
    expect(cfg.lockTimeout).toBe(60000);
  });
});

describe('CreateFileInputSchema', () => {
  test('validates create input', async () => {
    const { CreateFileInputSchema } = await import('../agent-workspace');
    const input = CreateFileInputSchema.parse({ name: 'doc.md', createdBy: 'ceo-ai' });
    expect(input.content).toBe('');
    expect(input.mimeType).toBe('text/plain');
  });
});

describe('UpdateFileInputSchema', () => {
  test('validates update input', async () => {
    const { UpdateFileInputSchema } = await import('../agent-workspace');
    const input = UpdateFileInputSchema.parse({ content: 'new content', updatedBy: 'ceo-ai' });
    expect(input.message).toBe('');
  });
});

describe('WorkspaceEngine', () => {
  function freshEngine() {
    const { WorkspaceEngine } = require('../agent-workspace');
    const eng = new WorkspaceEngine();
    return eng;
  }

  // ─── Workspace CRUD ─────────────────────────────────────────

  test('starts empty', () => {
    const { WorkspaceEngine } = require('../agent-workspace');
    const eng = new WorkspaceEngine();
    expect(eng.listWorkspaces()).toEqual([]);
  });

  test('creates a workspace', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Strategy Room', { description: 'For team strategy', agents: ['ceo-ai'] });
    expect(ws.id).toBeDefined();
    expect(ws.name).toBe('Strategy Room');
    expect(ws.description).toBe('For team strategy');
    expect(ws.agents).toEqual(['ceo-ai']);
    expect(ws.status).toBe('active');
    expect(ws.createdAt).toBeDefined();
    expect(ws.updatedAt).toBeDefined();
  });

  test('creates a workspace with minimal options', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Minimal');
    expect(ws.name).toBe('Minimal');
    expect(ws.description).toBe('');
    expect(ws.agents).toEqual([]);
  });

  test('getWorkspace returns a workspace by id', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const got = eng.getWorkspace(ws.id);
    expect(got).toBeDefined();
    expect(got!.name).toBe('Test');
  });

  test('getWorkspace returns undefined for unknown id', () => {
    const eng = freshEngine();
    expect(eng.getWorkspace('nonexistent')).toBeUndefined();
  });

  test('listWorkspaces returns all workspaces', () => {
    const eng = freshEngine();
    eng.createWorkspace('A');
    eng.createWorkspace('B');
    expect(eng.listWorkspaces()).toHaveLength(2);
  });

  test('listWorkspacesByAgent filters by agent', () => {
    const eng = freshEngine();
    eng.createWorkspace('A', { agents: ['ceo-ai'] });
    eng.createWorkspace('B', { agents: ['cfo-ai'] });
    eng.createWorkspace('C', { agents: ['ceo-ai', 'cfo-ai'] });
    expect(eng.listWorkspacesByAgent('ceo-ai')).toHaveLength(2);
    expect(eng.listWorkspacesByAgent('cfo-ai')).toHaveLength(2);
    expect(eng.listWorkspacesByAgent('none')).toHaveLength(0);
  });

  test('updateWorkspace modifies fields', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Old');
    const updated = eng.updateWorkspace(ws.id, { name: 'New', description: 'Updated', agents: ['ceo-ai'], status: 'archived' });
    expect(updated.name).toBe('New');
    expect(updated.description).toBe('Updated');
    expect(updated.agents).toEqual(['ceo-ai']);
    expect(updated.status).toBe('archived');
  });

  test('updateWorkspace partial update', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test', { description: 'Desc', agents: ['ceo-ai'] });
    const updated = eng.updateWorkspace(ws.id, { name: 'Renamed' });
    expect(updated.name).toBe('Renamed');
    expect(updated.description).toBe('Desc');
    expect(updated.agents).toEqual(['ceo-ai']);
  });

  test('updateWorkspace throws for unknown workspace', () => {
    const eng = freshEngine();
    expect(() => eng.updateWorkspace('none', { name: 'X' })).toThrow('not found');
  });

  test('deleteWorkspace removes workspace and its files', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    expect(eng.deleteWorkspace(ws.id)).toBe(true);
    expect(eng.getWorkspace(ws.id)).toBeUndefined();
    expect(eng.listFiles(ws.id)).toHaveLength(0);
  });

  test('deleteWorkspace returns false for unknown', () => {
    const eng = freshEngine();
    expect(eng.deleteWorkspace('none')).toBe(false);
  });

  test('listWorkspaces returns clones (immutable)', () => {
    const eng = freshEngine();
    eng.createWorkspace('Test');
    const list = eng.listWorkspaces();
    list[0].name = 'Hacked';
    const fresh = eng.listWorkspaces();
    expect(fresh[0].name).toBe('Test');
  });

  test('getWorkspace returns clones (immutable)', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const got = eng.getWorkspace(ws.id)!;
    got.name = 'Hacked';
    const fresh = eng.getWorkspace(ws.id)!;
    expect(fresh.name).toBe('Test');
  });

  // ─── File CRUD ────────────────────────────────────────────

  test('creates a file', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: '# Hello', mimeType: 'text/markdown', createdBy: 'ceo-ai' });
    expect(f.id).toBeDefined();
    expect(f.name).toBe('doc.md');
    expect(f.content).toBe('# Hello');
    expect(f.mimeType).toBe('text/markdown');
    expect(f.createdBy).toBe('ceo-ai');
    expect(f.version).toBe(1);
    expect(f.versions).toEqual([]);
    expect(f.lockedBy).toBeNull();
  });

  test('createFile throws for unknown workspace', () => {
    const eng = freshEngine();
    expect(() => eng.createFile('none', { name: 'doc.md', createdBy: 'ceo-ai' })).toThrow('not found');
  });

  test('getFile returns file by id', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    const got = eng.getFile(f.id);
    expect(got).toBeDefined();
    expect(got!.name).toBe('doc.md');
  });

  test('getFile returns undefined for unknown', () => {
    const eng = freshEngine();
    expect(eng.getFile('none')).toBeUndefined();
  });

  test('listFiles returns files for a workspace', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    eng.createFile(ws.id, { name: 'a.md', createdBy: 'ceo-ai' });
    eng.createFile(ws.id, { name: 'b.md', createdBy: 'ceo-ai' });
    expect(eng.listFiles(ws.id)).toHaveLength(2);
  });

  test('listFiles returns empty for workspace with no files', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    expect(eng.listFiles(ws.id)).toEqual([]);
  });

  test('listFiles does not return files from other workspaces', () => {
    const eng = freshEngine();
    const ws1 = eng.createWorkspace('A');
    const ws2 = eng.createWorkspace('B');
    eng.createFile(ws1.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    expect(eng.listFiles(ws2.id)).toHaveLength(0);
  });

  test('updateFile changes content and bumps version', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    const updated = eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    expect(updated.content).toBe('v2');
    expect(updated.version).toBe(2);
  });

  test('updateFile creates a version snapshot', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    const versions = eng.getFileVersions(f.id);
    expect(versions).toHaveLength(1);
    expect(versions[0].content).toBe('v1');
    expect(versions[0].version).toBe(1);
  });

  test('updateFile preserves message', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai', message: 'Updated content' });
    const versions = eng.getFileVersions(f.id);
    expect(versions[0].message).toBe('Updated content');
  });

  test('updateFile throws for locked file by different agent', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'cfo-ai');
    expect(() => eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' })).toThrow('locked by');
  });

  test('updateFile throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.updateFile('none', { content: 'x', updatedBy: 'ceo-ai' })).toThrow('not found');
  });

  test('deleteFile removes a file', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    expect(eng.deleteFile(f.id)).toBe(true);
    expect(eng.getFile(f.id)).toBeUndefined();
  });

  test('deleteFile returns false for unknown', () => {
    const eng = freshEngine();
    expect(eng.deleteFile('none')).toBe(false);
  });

  test('deleteFile throws for locked file', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'cfo-ai');
    expect(() => eng.deleteFile(f.id)).toThrow('locked by');
  });

  // ─── Lock / Unlock ─────────────────────────────────────────

  test('lockFile locks a file', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    const locked = eng.lockFile(f.id, 'ceo-ai');
    expect(locked.lockedBy).toBe('ceo-ai');
    expect(locked.lockExpiresAt).toBeDefined();
  });

  test('lockFile throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.lockFile('none', 'ceo-ai')).toThrow('not found');
  });

  test('lockFile throws when already locked by different agent', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    expect(() => eng.lockFile(f.id, 'cfo-ai')).toThrow('already locked');
  });

  test('lockFile allows re-lock by same agent', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    const relocked = eng.lockFile(f.id, 'ceo-ai');
    expect(relocked.lockedBy).toBe('ceo-ai');
  });

  test('unlockFile unlocks a file', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    const unlocked = eng.unlockFile(f.id, 'ceo-ai');
    expect(unlocked.lockedBy).toBeNull();
    expect(unlocked.lockExpiresAt).toBeNull();
  });

  test('unlockFile throws for wrong agent', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    expect(() => eng.unlockFile(f.id, 'cfo-ai')).toThrow('locked by');
  });

  test('unlockFile throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.unlockFile('none', 'ceo-ai')).toThrow('not found');
  });

  test('forceUnlockFile unlocks regardless of owner', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    const unlocked = eng.forceUnlockFile(f.id);
    expect(unlocked.lockedBy).toBeNull();
    expect(unlocked.lockExpiresAt).toBeNull();
  });

  test('forceUnlockFile throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.forceUnlockFile('none')).toThrow('not found');
  });

  // ─── Version History ───────────────────────────────────────

  test('getFileVersions returns all versions', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v3', updatedBy: 'ceo-ai' });
    const versions = eng.getFileVersions(f.id);
    expect(versions).toHaveLength(2);
    expect(versions[0].content).toBe('v1');
    expect(versions[1].content).toBe('v2');
  });

  test('getFileVersions throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.getFileVersions('none')).toThrow('not found');
  });

  test('getFileVersion returns specific version', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    const v1 = eng.getFileVersion(f.id, 1);
    expect(v1).toBeDefined();
    expect(v1!.content).toBe('v1');
  });

  test('getFileVersion returns undefined for missing version', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    expect(eng.getFileVersion(f.id, 99)).toBeUndefined();
  });

  test('revertFile restores content from a previous version', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v3', updatedBy: 'ceo-ai' });
    const reverted = eng.revertFile(f.id, 1, 'ceo-ai');
    expect(reverted.content).toBe('v1');
    expect(reverted.version).toBe(4);
  });

  test('revertFile creates a snapshot of current state before revert', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    eng.revertFile(f.id, 1, 'ceo-ai');
    const versions = eng.getFileVersions(f.id);
    expect(versions).toHaveLength(2);
    expect(versions[1].content).toBe('v2');
    expect(versions[1].message).toContain('Reverted to version 1');
  });

  test('revertFile throws for unknown file', () => {
    const eng = freshEngine();
    expect(() => eng.revertFile('none', 1, 'ceo-ai')).toThrow('not found');
  });

  test('revertFile throws for nonexistent version', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    expect(() => eng.revertFile(f.id, 99, 'ceo-ai')).toThrow('not found');
  });

  // ─── Config ────────────────────────────────────────────────

  test('updateConfig changes config', () => {
    const { WorkspaceEngine } = require('../agent-workspace');
    const eng = new WorkspaceEngine({ maxVersionsPerFile: 3 });
    expect(eng.getConfig().maxVersionsPerFile).toBe(3);
    eng.updateConfig({ maxVersionsPerFile: 10 });
    expect(eng.getConfig().maxVersionsPerFile).toBe(10);
  });

  test('enforces maxVersionsPerFile cap', () => {
    const { WorkspaceEngine } = require('../agent-workspace');
    const eng = new WorkspaceEngine({ maxVersionsPerFile: 2 });
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v3', updatedBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v4', updatedBy: 'ceo-ai' });
    const versions = eng.getFileVersions(f.id);
    expect(versions).toHaveLength(2);
    expect(versions[0].content).toBe('v2');
    expect(versions[1].content).toBe('v3');
  });

  // ─── Stats & Health ────────────────────────────────────────

  test('getStats returns correct aggregates', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('A');
    eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.createWorkspace('B');
    const stats = eng.getStats();
    expect(stats.totalWorkspaces).toBe(2);
    expect(stats.totalFiles).toBe(1);
    expect(stats.totalVersions).toBe(0);
    expect(stats.lockedFiles).toBe(0);
    expect(stats.activeWorkspaces).toBe(2);
    expect(stats.archivedWorkspaces).toBe(0);
  });

  test('getStats counts locked files and versions', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('A');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });
    eng.updateFile(f.id, { content: 'v2', updatedBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    const stats = eng.getStats();
    expect(stats.totalFiles).toBe(1);
    expect(stats.totalVersions).toBe(1);
    expect(stats.lockedFiles).toBe(1);
  });

  test('getStats counts archived workspaces', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Active');
    const ws2 = eng.createWorkspace('Archived');
    eng.updateWorkspace(ws2.id, { status: 'archived' });
    const stats = eng.getStats();
    expect(stats.activeWorkspaces).toBe(1);
    expect(stats.archivedWorkspaces).toBe(1);
  });

  test('getHealth returns healthy when workspaces exist', () => {
    const eng = freshEngine();
    eng.createWorkspace('Test');
    const health = eng.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.totalWorkspaces).toBe(1);
  });

  test('getHealth returns degraded when no workspaces', () => {
    const eng = freshEngine();
    const health = eng.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.totalWorkspaces).toBe(0);
  });

  test('getHealth counts stale locks', () => {
    const { WorkspaceEngine } = require('../agent-workspace');
    const eng = new WorkspaceEngine({ lockTimeout: 0, autoUnlock: true });
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.lockFile(f.id, 'ceo-ai');
    const health = eng.getHealth();
    expect(health.staleLocks).toBe(1);
    expect(health.lockedFileCount).toBe(0);
  });

  // ─── Export / Import / Clear ───────────────────────────────

  test('exportData returns all data', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    const data = eng.exportData();
    expect(data.workspaces).toHaveLength(1);
    expect(data.files).toHaveLength(1);
    expect(data.config).toBeDefined();
  });

  test('importData restores data', () => {
    const eng1 = freshEngine();
    const ws = eng1.createWorkspace('Test', { agents: ['ceo-ai'] });
    eng1.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    const data = eng1.exportData();

    const eng2 = freshEngine();
    const result = eng2.importData(data);
    expect(result.imported).toBe(2);
    expect(eng2.listWorkspaces()).toHaveLength(1);
    expect(eng2.listFiles(ws.id)).toHaveLength(1);
  });

  test('importData skips duplicates', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    const data = eng.exportData();
    const result = eng.importData(data);
    expect(result.imported).toBe(0);
  });

  test('clear removes all data', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    eng.createFile(ws.id, { name: 'doc.md', createdBy: 'ceo-ai' });
    eng.clear();
    expect(eng.listWorkspaces()).toEqual([]);
    expect(eng.listFiles(ws.id)).toEqual([]);
  });

  // ─── Immutability ──────────────────────────────────────────

  test('engine returns immutable copies from all public methods', () => {
    const eng = freshEngine();
    const ws = eng.createWorkspace('Test');
    const f = eng.createFile(ws.id, { name: 'doc.md', content: 'v1', createdBy: 'ceo-ai' });

    const gotWs = eng.getWorkspace(ws.id)!;
    gotWs.name = 'Hacked';
    expect(eng.getWorkspace(ws.id)!.name).toBe('Test');

    const gotFile = eng.getFile(f.id)!;
    gotFile.content = 'Hacked';
    expect(eng.getFile(f.id)!.content).toBe('v1');

    const locked = eng.lockFile(f.id, 'ceo-ai');
    locked.lockedBy = null;
    expect(eng.getFile(f.id)!.lockedBy).toBe('ceo-ai');
  });
});

describe('singleton', () => {
  test('agentWorkspaceEngine is a WorkspaceEngine instance', async () => {
    const { agentWorkspaceEngine, WorkspaceEngine } = await import('../agent-workspace');
    expect(agentWorkspaceEngine).toBeInstanceOf(WorkspaceEngine);
  });

  test('singleton starts empty', async () => {
    const { agentWorkspaceEngine } = await import('../agent-workspace');
    agentWorkspaceEngine.clear();
    expect(agentWorkspaceEngine.listWorkspaces()).toEqual([]);
  });
});
