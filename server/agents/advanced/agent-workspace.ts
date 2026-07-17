import { z } from 'zod';

// ─── Config ──────────────────────────────────────────────────────

export const WorkspaceConfigSchema = z.object({
  maxFileSize: z.number().int().positive().default(1_048_576),
  maxVersionsPerFile: z.number().int().min(1).max(100).default(20),
  lockTimeout: z.number().int().nonnegative().default(300_000),
  autoUnlock: z.boolean().default(true),
});
export type WorkspaceConfig = z.infer<typeof WorkspaceConfigSchema>;

// ─── File Version ─────────────────────────────────────────────────

export const FileVersionSchema = z.object({
  id: z.string().min(1).max(64),
  fileId: z.string().min(1).max(64),
  content: z.string(),
  version: z.number().int().positive(),
  updatedBy: z.string().min(1),
  message: z.string().default(''),
  timestamp: z.string(),
});
export type FileVersion = z.infer<typeof FileVersionSchema>;

// ─── Workspace File ───────────────────────────────────────────────

export const WorkspaceFileSchema = z.object({
  id: z.string().min(1).max(64),
  workspaceId: z.string().min(1).max(64),
  name: z.string().min(1),
  content: z.string().default(''),
  mimeType: z.string().default('text/plain'),
  lockedBy: z.string().nullable().default(null),
  lockExpiresAt: z.string().nullable().default(null),
  version: z.number().int().positive().default(1),
  versions: z.array(FileVersionSchema).default([]),
  createdBy: z.string().min(1),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type WorkspaceFile = z.infer<typeof WorkspaceFileSchema>;

// ─── Workspace ────────────────────────────────────────────────────

export const WorkspaceSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1),
  description: z.string().default(''),
  agents: z.array(z.string()).default([]),
  status: z.enum(['active', 'archived']).default('active'),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

// ─── Create / Update Inputs ───────────────────────────────────────

export const CreateFileInputSchema = z.object({
  name: z.string().min(1),
  content: z.string().default(''),
  mimeType: z.string().default('text/plain'),
  createdBy: z.string().min(1),
});
export type CreateFileInput = z.infer<typeof CreateFileInputSchema>;

export const UpdateFileInputSchema = z.object({
  content: z.string(),
  updatedBy: z.string().min(1),
  message: z.string().default(''),
});
export type UpdateFileInput = z.infer<typeof UpdateFileInputSchema>;

// ─── Stats & Health ───────────────────────────────────────────────

export const WorkspaceStatsSchema = z.object({
  totalWorkspaces: z.number().int().nonnegative(),
  totalFiles: z.number().int().nonnegative(),
  totalVersions: z.number().int().nonnegative(),
  lockedFiles: z.number().int().nonnegative(),
  activeWorkspaces: z.number().int().nonnegative(),
  archivedWorkspaces: z.number().int().nonnegative(),
  avgVersionsPerFile: z.number().nonnegative(),
});
export type WorkspaceStats = z.infer<typeof WorkspaceStatsSchema>;

export const WorkspaceHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded']),
  totalWorkspaces: z.number().int().nonnegative(),
  totalFiles: z.number().int().nonnegative(),
  lockedFileCount: z.number().int().nonnegative(),
  staleLocks: z.number().int().nonnegative(),
});
export type WorkspaceHealth = z.infer<typeof WorkspaceHealthSchema>;

// ─── Helpers ──────────────────────────────────────────────────────

let idCounter = 0;
function genId(prefix = 'w'): string {
  idCounter++;
  return `${prefix}-${idCounter}-${Date.now().toString(36)}`;
}

function now(): string {
  return new Date().toISOString();
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

// ─── Engine ───────────────────────────────────────────────────────

export class WorkspaceEngine {
  private workspaces: Map<string, Workspace> = new Map();
  private files: Map<string, WorkspaceFile> = new Map();
  private config: WorkspaceConfig;

  constructor(config?: Partial<WorkspaceConfig>) {
    this.config = WorkspaceConfigSchema.parse(config ?? {});
  }

  updateConfig(partial: Partial<WorkspaceConfig>): WorkspaceConfig {
    this.config = WorkspaceConfigSchema.parse({ ...this.config, ...partial });
    return deepClone(this.config);
  }

  getConfig(): WorkspaceConfig {
    return deepClone(this.config);
  }

  // ─── Workspace CRUD ───────────────────────────────────────────

  createWorkspace(name: string, options?: { description?: string; agents?: string[] }): Workspace {
    const ws: Workspace = {
      id: genId('ws'),
      name,
      description: options?.description ?? '',
      agents: options?.agents ?? [],
      status: 'active',
      createdAt: now(),
      updatedAt: now(),
    };
    const parsed = WorkspaceSchema.parse(ws);
    this.workspaces.set(parsed.id, parsed);
    return deepClone(parsed);
  }

  getWorkspace(id: string): Workspace | undefined {
    const ws = this.workspaces.get(id);
    return ws ? deepClone(ws) : undefined;
  }

  listWorkspaces(): Workspace[] {
    return Array.from(this.workspaces.values()).map(deepClone);
  }

  listWorkspacesByAgent(agentId: string): Workspace[] {
    return Array.from(this.workspaces.values())
      .filter(ws => ws.agents.includes(agentId))
      .map(deepClone);
  }

  updateWorkspace(id: string, data: { name?: string; description?: string; agents?: string[]; status?: 'active' | 'archived' }): Workspace {
    const ws = this.workspaces.get(id);
    if (!ws) throw new Error(`Workspace ${id} not found`);
    if (data.name !== undefined) ws.name = data.name;
    if (data.description !== undefined) ws.description = data.description;
    if (data.agents !== undefined) ws.agents = data.agents;
    if (data.status !== undefined) ws.status = data.status;
    ws.updatedAt = now();
    const parsed = WorkspaceSchema.parse(ws);
    this.workspaces.set(id, parsed);
    return deepClone(parsed);
  }

  deleteWorkspace(id: string): boolean {
    const existed = this.workspaces.has(id);
    this.workspaces.delete(id);
    for (const [fid, f] of this.files) {
      if (f.workspaceId === id) this.files.delete(fid);
    }
    return existed;
  }

  // ─── File CRUD ────────────────────────────────────────────────

  createFile(workspaceId: string, input: CreateFileInput): WorkspaceFile {
    if (!this.workspaces.has(workspaceId)) throw new Error(`Workspace ${workspaceId} not found`);
    const file: WorkspaceFile = {
      id: genId('f'),
      workspaceId,
      name: input.name,
      content: input.content,
      mimeType: input.mimeType,
      lockedBy: null,
      lockExpiresAt: null,
      version: 1,
      versions: [],
      createdBy: input.createdBy,
      createdAt: now(),
      updatedAt: now(),
    };
    const parsed = WorkspaceFileSchema.parse(file);
    this.files.set(parsed.id, parsed);
    return deepClone(parsed);
  }

  getFile(id: string): WorkspaceFile | undefined {
    const f = this.files.get(id);
    return f ? deepClone(f) : undefined;
  }

  listFiles(workspaceId: string): WorkspaceFile[] {
    return Array.from(this.files.values())
      .filter(f => f.workspaceId === workspaceId)
      .map(deepClone);
  }

  updateFile(id: string, input: UpdateFileInput): WorkspaceFile {
    const f = this.files.get(id);
    if (!f) throw new Error(`File ${id} not found`);

    if (f.lockedBy && f.lockedBy !== input.updatedBy && !this.isLockExpired(f)) {
      throw new Error(`File ${id} is locked by ${f.lockedBy}`);
    }

    if (f.content.length > this.config.maxFileSize) {
      throw new Error(`File content exceeds max size of ${this.config.maxFileSize} bytes`);
    }

    const version: FileVersion = {
      id: genId('v'),
      fileId: id,
      content: f.content,
      version: f.version,
      updatedBy: input.updatedBy,
      message: input.message,
      timestamp: now(),
    };
    f.versions.push(version);

    if (f.versions.length > this.config.maxVersionsPerFile) {
      f.versions = f.versions.slice(f.versions.length - this.config.maxVersionsPerFile);
    }

    f.content = input.content;
    f.version++;
    f.updatedAt = now();
    if (f.lockedBy === input.updatedBy) {
      f.lockExpiresAt = new Date(Date.now() + this.config.lockTimeout).toISOString();
    }

    const parsed = WorkspaceFileSchema.parse(f);
    this.files.set(id, parsed);
    return deepClone(parsed);
  }

  deleteFile(id: string): boolean {
    const f = this.files.get(id);
    if (!f) return false;
    if (f.lockedBy && !this.isLockExpired(f)) {
      throw new Error(`File ${id} is locked by ${f.lockedBy}`);
    }
    this.files.delete(id);
    return true;
  }

  // ─── Lock / Unlock ───────────────────────────────────────────

  lockFile(fileId: string, agentId: string): WorkspaceFile {
    const f = this.files.get(fileId);
    if (!f) throw new Error(`File ${fileId} not found`);
    if (f.lockedBy && f.lockedBy !== agentId && !this.isLockExpired(f)) {
      throw new Error(`File ${fileId} is already locked by ${f.lockedBy}`);
    }
    f.lockedBy = agentId;
    f.lockExpiresAt = new Date(Date.now() + this.config.lockTimeout).toISOString();
    f.updatedAt = now();
    const parsed = WorkspaceFileSchema.parse(f);
    this.files.set(fileId, parsed);
    return deepClone(parsed);
  }

  unlockFile(fileId: string, agentId: string): WorkspaceFile {
    const f = this.files.get(fileId);
    if (!f) throw new Error(`File ${fileId} not found`);
    if (f.lockedBy && f.lockedBy !== agentId && !this.isLockExpired(f)) {
      throw new Error(`File ${fileId} is locked by ${f.lockedBy}, not ${agentId}`);
    }
    f.lockedBy = null;
    f.lockExpiresAt = null;
    f.updatedAt = now();
    const parsed = WorkspaceFileSchema.parse(f);
    this.files.set(fileId, parsed);
    return deepClone(parsed);
  }

  forceUnlockFile(fileId: string): WorkspaceFile {
    const f = this.files.get(fileId);
    if (!f) throw new Error(`File ${fileId} not found`);
    f.lockedBy = null;
    f.lockExpiresAt = null;
    f.updatedAt = now();
    const parsed = WorkspaceFileSchema.parse(f);
    this.files.set(fileId, parsed);
    return deepClone(parsed);
  }

  private isLockExpired(f: WorkspaceFile): boolean {
    if (!f.lockExpiresAt || !this.config.autoUnlock) return false;
    return new Date(f.lockExpiresAt).getTime() <= Date.now();
  }

  // ─── Version History ─────────────────────────────────────────

  getFileVersions(fileId: string): FileVersion[] {
    const f = this.files.get(fileId);
    if (!f) throw new Error(`File ${fileId} not found`);
    return f.versions.map(deepClone);
  }

  getFileVersion(fileId: string, version: number): FileVersion | undefined {
    const f = this.files.get(fileId);
    if (!f) return undefined;
    const target = f.versions.find(v => v.version === version);
    return target ? deepClone(target) : undefined;
  }

  revertFile(fileId: string, version: number, revertedBy: string): WorkspaceFile {
    const f = this.files.get(fileId);
    if (!f) throw new Error(`File ${fileId} not found`);

    const target = f.versions.find(v => v.version === version);
    if (!target) throw new Error(`Version ${version} not found for file ${fileId}`);

    const revertVersion: FileVersion = {
      id: genId('v'),
      fileId,
      content: f.content,
      version: f.version,
      updatedBy: revertedBy,
      message: `Reverted to version ${version}`,
      timestamp: now(),
    };
    f.versions.push(revertVersion);

    if (f.versions.length > this.config.maxVersionsPerFile) {
      f.versions = f.versions.slice(f.versions.length - this.config.maxVersionsPerFile);
    }

    f.content = target.content;
    f.version++;
    f.updatedAt = now();

    const parsed = WorkspaceFileSchema.parse(f);
    this.files.set(fileId, parsed);
    return deepClone(parsed);
  }

  // ─── Stats & Health ──────────────────────────────────────────

  getStats(): WorkspaceStats {
    const allWorkspaces = Array.from(this.workspaces.values());
    const allFiles = Array.from(this.files.values());
    const totalVersions = allFiles.reduce((sum, f) => sum + f.versions.length, 0);
    const lockedFiles = allFiles.filter(f => f.lockedBy !== null && !this.isLockExpired(f)).length;
    const activeWs = allWorkspaces.filter(ws => ws.status === 'active').length;
    const archivedWs = allWorkspaces.filter(ws => ws.status === 'archived').length;
    const avgVersions = allFiles.length > 0 ? totalVersions / allFiles.length : 0;

    return {
      totalWorkspaces: allWorkspaces.length,
      totalFiles: allFiles.length,
      totalVersions,
      lockedFiles,
      activeWorkspaces: activeWs,
      archivedWorkspaces: archivedWs,
      avgVersionsPerFile: avgVersions,
    };
  }

  getHealth(): WorkspaceHealth {
    const allFiles = Array.from(this.files.values());
    const lockedFiles = allFiles.filter(f => f.lockedBy !== null && !this.isLockExpired(f)).length;
    const staleLocks = allFiles.filter(f => f.lockedBy !== null && this.isLockExpired(f)).length;

    return {
      status: this.workspaces.size > 0 ? 'healthy' : 'degraded',
      totalWorkspaces: this.workspaces.size,
      totalFiles: allFiles.length,
      lockedFileCount: lockedFiles,
      staleLocks,
    };
  }

  // ─── Export / Import ─────────────────────────────────────────

  exportData(): { workspaces: Workspace[]; files: WorkspaceFile[]; config: WorkspaceConfig } {
    return {
      workspaces: Array.from(this.workspaces.values()).map(deepClone),
      files: Array.from(this.files.values()).map(deepClone),
      config: deepClone(this.config),
    };
  }

  importData(data: { workspaces?: Workspace[]; files?: WorkspaceFile[]; config?: WorkspaceConfig }): { imported: number } {
    let imported = 0;
    if (data.workspaces) {
      for (const ws of data.workspaces) {
        const parsed = WorkspaceSchema.parse(ws);
        if (!this.workspaces.has(parsed.id)) {
          this.workspaces.set(parsed.id, parsed);
          imported++;
        }
      }
    }
    if (data.files) {
      for (const f of data.files) {
        const parsed = WorkspaceFileSchema.parse(f);
        if (!this.files.has(parsed.id)) {
          this.files.set(parsed.id, parsed);
          imported++;
        }
      }
    }
    return { imported };
  }

  clear(): void {
    this.workspaces.clear();
    this.files.clear();
  }
}

export const agentWorkspaceEngine = new WorkspaceEngine();
