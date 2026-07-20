import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import {
  DATA_DIR, SandboxContext, SandboxConfig,
  SandboxViolationError, type SandboxViolationType,
} from './sandbox-types';

export function getSandboxRoot(agentId: string): string {
  return path.resolve(DATA_DIR, 'sandboxes', agentId);
}

export function isPathEscaped(requestedPath: string, sandboxRoot: string): boolean {
  if (requestedPath.includes('\x00')) return true;
  const resolved = path.resolve(sandboxRoot, requestedPath);
  if (!resolved.startsWith(sandboxRoot)) return true;
  return false;
}

export function resolveSandboxPath(context: Pick<SandboxContext, 'sandboxRoot' | 'agentId'>, requestedPath: string): string {
  const { sandboxRoot } = context;
  if (isPathEscaped(requestedPath, sandboxRoot)) {
    throw new SandboxViolationError(
      'path_traversal',
      `Path traversal blocked: "${requestedPath}" resolves outside sandbox root "${sandboxRoot}"`,
      'sandbox_fs',
      context.agentId,
    );
  }
  return path.resolve(sandboxRoot, requestedPath);
}

export async function ensureSandboxDir(context: Pick<SandboxContext, 'sandboxRoot'>): Promise<void> {
  await fs.mkdir(context.sandboxRoot, { recursive: true });
}

export interface QuotaTracker {
  agentId: string;
  usedBytes: number;
  maxBytes: number;
}

const quotaMap = new Map<string, QuotaTracker>();

export function getOrCreateQuota(agentId: string, maxBytes: number): QuotaTracker {
  let tracker = quotaMap.get(agentId);
  if (!tracker) {
    tracker = { agentId, usedBytes: 0, maxBytes };
    quotaMap.set(agentId, tracker);
  }
  return tracker;
}

export function checkQuota(agentId: string, additionalBytes: number): void {
  const tracker = quotaMap.get(agentId);
  if (!tracker) return;
  if (tracker.usedBytes + additionalBytes > tracker.maxBytes) {
    throw new SandboxViolationError(
      'quota_exceeded',
      `Quota exceeded: ${tracker.usedBytes + additionalBytes} > ${tracker.maxBytes} bytes`,
      'sandbox_fs',
      agentId,
    );
  }
}

export function trackQuotaUsage(agentId: string, bytes: number): void {
  const tracker = quotaMap.get(agentId);
  if (tracker) {
    tracker.usedBytes += bytes;
  }
}

export function getQuota(agentId: string): QuotaTracker | undefined {
  return quotaMap.get(agentId);
}

export function resetQuota(agentId: string): void {
  quotaMap.delete(agentId);
}

export function resetAllQuotas(): void {
  quotaMap.clear();
}

export class SandboxFS {
  private context: SandboxContext;

  constructor(context: SandboxContext) {
    this.context = context;
  }

  private resolve(requestedPath: string): string {
    return resolveSandboxPath(this.context, requestedPath);
  }

  async readFile(filePath: string, encoding?: BufferEncoding): Promise<string> {
    const resolved = this.resolve(filePath);
    const content = await fs.readFile(resolved, encoding ?? 'utf-8');
    return content;
  }

  async writeFile(filePath: string, content: string | Buffer): Promise<void> {
    const resolved = this.resolve(filePath);
    const bytes = typeof content === 'string' ? Buffer.byteLength(content, 'utf-8') : content.length;
    checkQuota(this.context.agentId, bytes);
    await fs.mkdir(path.dirname(resolved), { recursive: true });
    await fs.writeFile(resolved, content);
    trackQuotaUsage(this.context.agentId, bytes);
  }

  async listFiles(dirPath?: string): Promise<string[]> {
    const resolved = this.resolve(dirPath ?? '');
    await fs.mkdir(resolved, { recursive: true });
    const entries = await fs.readdir(resolved, { withFileTypes: true });
    return entries.map(e => e.name);
  }

  async deleteFile(filePath: string): Promise<boolean> {
    const resolved = this.resolve(filePath);
    await fs.unlink(resolved);
    return true;
  }

  async fileExists(filePath: string): Promise<boolean> {
    const resolved = this.resolve(filePath);
    try {
      await fs.access(resolved);
      return true;
    } catch {
      return false;
    }
  }

  async stat(filePath: string): Promise<{ size: number; isFile: boolean; isDirectory: boolean; mtimeMs: number }> {
    const resolved = this.resolve(filePath);
    const s = await fs.stat(resolved);
    return {
      size: s.size,
      isFile: s.isFile(),
      isDirectory: s.isDirectory(),
      mtimeMs: s.mtimeMs,
    };
  }
}

type BufferEncoding = 'utf-8' | 'ascii' | 'base64' | 'hex' | 'binary';
