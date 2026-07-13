import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  Message, AgentInfo, DLQEntry, Context, CommConfig, DeliveryTier,
} from './types';
import {
  MessageSchema, AgentInfoSchema, DLQEntrySchema, ContextSchema,
  COMM_DATA_DIR, COMM_REGISTRY_FILE, COMM_WAL_DIR, COMM_DLQ_DIR,
  COMM_ARCHIVE_DIR, COMM_CONTEXTS_DIR,
} from './types';
import { getConfig } from './config';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJSON<T>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJSON(filePath: string, data: unknown): boolean {
  try {
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch {
    return false;
  }
}

function appendJSON(filePath: string, data: unknown): boolean {
  try {
    ensureDir(path.dirname(filePath));
    const line = JSON.stringify(data) + '\n';
    fs.appendFileSync(filePath, line, 'utf-8');
    return true;
  } catch {
    return false;
  }
}

export class CommStore {
  private baseDir: string;
  private registryCache: Map<string, AgentInfo> = new Map();
  private inactiveCache: Map<string, AgentInfo> = new Map();

  constructor(baseDir: string) {
    this.baseDir = baseDir;
    this.initDirectories();
    this.loadRegistry();
  }

  private initDirectories(): void {
    ensureDir(this.baseDir);
    ensureDir(path.join(this.baseDir, COMM_WAL_DIR));
    ensureDir(path.join(this.baseDir, COMM_DLQ_DIR));
    ensureDir(path.join(this.baseDir, COMM_ARCHIVE_DIR));
    ensureDir(path.join(this.baseDir, COMM_CONTEXTS_DIR));
  }

  get baseDirectory(): string {
    return this.baseDir;
  }

  private agentInboxDir(agentId: string): string {
    return path.join(this.baseDir, 'inboxes', agentId);
  }

  private agentOutboxDir(agentId: string): string {
    return path.join(this.baseDir, 'outboxes', agentId);
  }

  private registryFile(): string {
    return path.join(this.baseDir, COMM_REGISTRY_FILE);
  }

  private agentInboxFile(agentId: string, seq: number): string {
    return path.join(this.agentInboxDir(agentId), `${seq}.json`);
  }

  private agentOutboxFile(agentId: string, seq: number): string {
    return path.join(this.agentOutboxDir(agentId), `${seq}.json`);
  }

  private walFile(): string {
    const timestamp = Date.now();
    return path.join(this.baseDir, COMM_WAL_DIR, `${timestamp}-${crypto.randomUUID()}.json`);
  }

  private dlqFile(entryId: string): string {
    return path.join(this.baseDir, COMM_DLQ_DIR, `${entryId}.json`);
  }

  private contextDir(contextId: string): string {
    return path.join(this.baseDir, COMM_CONTEXTS_DIR, contextId);
  }

  private contextFile(contextId: string): string {
    return path.join(this.contextDir(contextId), 'meta.json');
  }

  private contextThreadFile(contextId: string): string {
    return path.join(this.contextDir(contextId), 'thread.jsonl');
  }

  private loadRegistry(): void {
    const data = readJSON<{ active: AgentInfo[]; inactive: AgentInfo[] }>(this.registryFile());
    if (data) {
      for (const agent of data.active) {
        this.registryCache.set(agent.agentId, agent);
      }
      for (const agent of data.inactive) {
        this.inactiveCache.set(agent.agentId, agent);
      }
    }
  }

  private saveRegistry(): boolean {
    const active = Array.from(this.registryCache.values());
    const inactive = Array.from(this.inactiveCache.values());
    return writeJSON(this.registryFile(), { active, inactive });
  }

  registerAgent(agent: AgentInfo): boolean {
    if (this.registryCache.has(agent.agentId)) return false;
    this.registryCache.set(agent.agentId, agent);
    ensureDir(this.agentInboxDir(agent.agentId));
    ensureDir(this.agentOutboxDir(agent.agentId));
    return this.saveRegistry();
  }

  updateAgent(agentId: string, updates: Partial<AgentInfo>): AgentInfo | null {
    const existing = this.registryCache.get(agentId) || this.inactiveCache.get(agentId);
    if (!existing) return null;
    const updated = { ...existing, ...updates };
    if (updated.status === 'active') {
      this.registryCache.set(agentId, updated);
      this.inactiveCache.delete(agentId);
    } else if (['zombie', 'paused'].includes(updated.status)) {
      this.registryCache.delete(agentId);
      this.inactiveCache.set(agentId, updated);
    } else {
      this.registryCache.set(agentId, updated);
    }
    this.saveRegistry();
    return updated;
  }

  getAgent(agentId: string): AgentInfo | null {
    return this.registryCache.get(agentId) || this.inactiveCache.get(agentId) || null;
  }

  getActiveAgents(): AgentInfo[] {
    return Array.from(this.registryCache.values()).filter(a => a.status === 'active');
  }

  getAllAgents(): AgentInfo[] {
    return [
      ...Array.from(this.registryCache.values()),
      ...Array.from(this.inactiveCache.values()),
    ];
  }

  removeAgent(agentId: string): boolean {
    const existed = this.registryCache.delete(agentId) || this.inactiveCache.delete(agentId);
    if (existed) this.saveRegistry();
    return existed;
  }

  agentExists(agentId: string): boolean {
    return this.registryCache.has(agentId) || this.inactiveCache.has(agentId);
  }

  resolveRecipient(recipient: string): string[] {
    const direct = this.registryCache.get(recipient);
    if (direct && direct.status === 'active') return [recipient];

    const byDept = Array.from(this.registryCache.values())
      .filter(a => a.department === recipient && a.status === 'active')
      .map(a => a.agentId);

    if (byDept.length > 0) return byDept;

    return [];
  }

  setHeartbeat(agentId: string): boolean {
    const agent = this.getAgent(agentId);
    if (!agent) return false;
    agent.lastHeartbeat = new Date().toISOString();
    agent.status = 'active';
    this.registryCache.set(agentId, agent);
    this.inactiveCache.delete(agentId);
    return this.saveRegistry();
  }

  checkZombies(config: CommConfig): AgentInfo[] {
    const now = Date.now();
    const zombies: AgentInfo[] = [];
    for (const [id, agent] of this.registryCache) {
      if (!agent.lastHeartbeat) {
        zombies.push(agent);
        continue;
      }
      const elapsed = now - new Date(agent.lastHeartbeat).getTime();
      if (elapsed > config.zombieAfterHours * 3600000) {
        agent.status = 'zombie';
        this.registryCache.delete(id);
        this.inactiveCache.set(id, agent);
        zombies.push(agent);
      }
    }
    if (zombies.length > 0) this.saveRegistry();
    return zombies;
  }

  writeWAL(message: Message): boolean {
    return appendJSON(this.walFile(), message);
  }

  replayWAL(): Message[] {
    const walDir = path.join(this.baseDir, COMM_WAL_DIR);
    if (!fs.existsSync(walDir)) return [];
    const files = fs.readdirSync(walDir)
      .filter(f => f.endsWith('.json'))
      .sort();
    const messages: Message[] = [];
    for (const file of files) {
      const content = fs.readFileSync(path.join(walDir, file), 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          const msg = MessageSchema.parse(parsed);
          messages.push(msg);
        } catch {
          continue;
        }
      }
    }
    return messages;
  }

  clearWAL(): boolean {
    const walDir = path.join(this.baseDir, COMM_WAL_DIR);
    if (!fs.existsSync(walDir)) return true;
    const files = fs.readdirSync(walDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      try {
        fs.unlinkSync(path.join(walDir, file));
      } catch {
        return false;
      }
    }
    return true;
  }

  sendToInbox(agentId: string, message: Message): boolean {
    const agent = this.getAgent(agentId);
    if (!agent) return false;
    ensureDir(this.agentInboxDir(agentId));
    const existing = this.getInboxSize(agentId);
    if (agent.status === 'paused') return false;
    if (existing >= agent.maxInboxSize) return false;
    return appendJSON(
      path.join(this.agentInboxDir(agentId), 'messages.jsonl'),
      message
    );
  }

  getInboxSize(agentId: string): number {
    const file = path.join(this.agentInboxDir(agentId), 'messages.jsonl');
    if (!fs.existsSync(file)) return 0;
    try {
      const content = fs.readFileSync(file, 'utf-8');
      return content.split('\n').filter(l => l.trim()).length;
    } catch {
      return 0;
    }
  }

  readInbox(agentId: string, limit: number = 50): Message[] {
    const file = path.join(this.agentInboxDir(agentId), 'messages.jsonl');
    if (!fs.existsSync(file)) return [];
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      const messages: Message[] = [];
      for (const line of lines.slice(0, limit)) {
        try {
          const parsed = JSON.parse(line);
          messages.push(MessageSchema.parse(parsed));
        } catch {
          continue;
        }
      }
      return messages;
    } catch {
      return [];
    }
  }

  markInboxRead(agentId: string, messageIds: string[]): number {
    const file = path.join(this.agentInboxDir(agentId), 'messages.jsonl');
    if (!fs.existsSync(file)) return 0;
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      const updatedLines = lines.map(line => {
        try {
          const msg = JSON.parse(line);
          if (messageIds.includes(msg.messageId)) {
            msg.status = 'read';
            msg.readAt = new Date().toISOString();
          }
          return JSON.stringify(msg);
        } catch {
          return line;
        }
      });
      fs.writeFileSync(file, updatedLines.join('\n') + '\n', 'utf-8');
      return messageIds.length;
    } catch {
      return 0;
    }
  }

  archiveInboxMessages(agentId: string, olderThanDays: number): number {
    const file = path.join(this.agentInboxDir(agentId), 'messages.jsonl');
    if (!fs.existsSync(file)) return 0;
    const archiveDir = path.join(this.baseDir, COMM_ARCHIVE_DIR, agentId);
    ensureDir(archiveDir);
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      const cutoff = Date.now() - olderThanDays * 86400000;
      const kept: string[] = [];
      const archived: string[] = [];
      for (const line of lines) {
        try {
          const msg = JSON.parse(line);
          const msgTime = new Date(msg.sentAt).getTime();
          if (msgTime < cutoff) {
            archived.push(line);
          } else {
            kept.push(line);
          }
        } catch {
          kept.push(line);
        }
      }
      if (archived.length > 0) {
        const archiveFile = path.join(archiveDir, `${Date.now()}.jsonl`);
        fs.writeFileSync(archiveFile, archived.join('\n') + '\n', 'utf-8');
      }
      fs.writeFileSync(file, kept.join('\n') + '\n', 'utf-8');
      return archived.length;
    } catch {
      return 0;
    }
  }

  appendToOutbox(agentId: string, message: Message): boolean {
    ensureDir(this.agentOutboxDir(agentId));
    return appendJSON(
      path.join(this.agentOutboxDir(agentId), 'messages.jsonl'),
      message
    );
  }

  readOutbox(agentId: string, limit: number = 50): Message[] {
    const file = path.join(this.agentOutboxDir(agentId), 'messages.jsonl');
    if (!fs.existsSync(file)) return [];
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      const messages: Message[] = [];
      for (const line of lines.slice(0, limit)) {
        try {
          const parsed = JSON.parse(line);
          messages.push(MessageSchema.parse(parsed));
        } catch {
          continue;
        }
      }
      return messages;
    } catch {
      return [];
    }
  }

  writeDLQ(entry: DLQEntry): boolean {
    return writeJSON(this.dlqFile(entry.entryId), entry);
  }

  readDLQ(): DLQEntry[] {
    const dlqDir = path.join(this.baseDir, COMM_DLQ_DIR);
    if (!fs.existsSync(dlqDir)) return [];
    const files = fs.readdirSync(dlqDir).filter(f => f.endsWith('.json'));
    const entries: DLQEntry[] = [];
    for (const file of files) {
      try {
        const data = readJSON<unknown>(path.join(dlqDir, file));
        if (data) {
          entries.push(DLQEntrySchema.parse(data));
        }
      } catch {
        continue;
      }
    }
    entries.sort((a, b) => new Date(b.failedAt).getTime() - new Date(a.failedAt).getTime());
    return entries;
  }

  getDLQCount(): number {
    const dlqDir = path.join(this.baseDir, COMM_DLQ_DIR);
    if (!fs.existsSync(dlqDir)) return 0;
    return fs.readdirSync(dlqDir).filter(f => f.endsWith('.json')).length;
  }

  drainDLQ(entryIds?: string[]): number {
    const dlqDir = path.join(this.baseDir, COMM_DLQ_DIR);
    if (!fs.existsSync(dlqDir)) return 0;
    let files: string[];
    if (entryIds) {
      const idSet = new Set(entryIds);
      files = fs.readdirSync(dlqDir)
        .filter(f => f.endsWith('.json') && idSet.has(f.replace('.json', '')));
    } else {
      files = fs.readdirSync(dlqDir).filter(f => f.endsWith('.json'));
    }
    let count = 0;
    for (const file of files) {
      try {
        fs.unlinkSync(path.join(dlqDir, file));
        count++;
      } catch {
        continue;
      }
    }
    return count;
  }

  createContext(context: Context): boolean {
    const dir = this.contextDir(context.contextId);
    ensureDir(dir);
    if (!writeJSON(this.contextFile(context.contextId), context)) return false;
    fs.writeFileSync(this.contextThreadFile(context.contextId), '', 'utf-8');
    return true;
  }

  getContext(contextId: string): Context | null {
    const data = readJSON<unknown>(this.contextFile(contextId));
    if (!data) return null;
    try {
      return ContextSchema.parse(data);
    } catch {
      return null;
    }
  }

  updateContext(contextId: string, updates: Partial<Context>): Context | null {
    const existing = this.getContext(contextId);
    if (!existing) return null;
    const updated = { ...existing, ...updates };
    if (writeJSON(this.contextFile(contextId), updated)) return updated;
    return null;
  }

  appendToContextThread(contextId: string, messageId: string): boolean {
    const context = this.getContext(contextId);
    if (!context) return false;
    context.thread.push(messageId);
    context.thread = Array.from(new Set(context.thread));
    return this.updateContext(contextId, { thread: context.thread }) !== null;
  }

  getContextThread(contextId: string): string[] {
    const context = this.getContext(contextId);
    return context?.thread ?? [];
  }

  listContexts(participantId?: string): Context[] {
    const dir = path.join(this.baseDir, COMM_CONTEXTS_DIR);
    if (!fs.existsSync(dir)) return [];
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => e.isDirectory());
    const contexts: Context[] = [];
    for (const entry of entries) {
      const data = readJSON<unknown>(
        path.join(dir, entry.name, 'meta.json')
      );
      if (!data) continue;
      try {
        const ctx = ContextSchema.parse(data);
        if (!participantId || ctx.participantIds.includes(participantId)) {
          contexts.push(ctx);
        }
      } catch {
        continue;
      }
    }
    contexts.sort((a, b) => new Date(b.created).getTime() - new Date(a.created).getTime());
    return contexts;
  }

  getUnreadCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const [agentId] of this.registryCache) {
      const count = this.getInboxSize(agentId);
      if (count > 0) counts[agentId] = count;
    }
    return counts;
  }

  getTotalUnread(): number {
    let total = 0;
    for (const [agentId] of this.registryCache) {
      total += this.getInboxSize(agentId);
    }
    return total;
  }

  getStoreStats(): {
    agents: number;
    activeAgents: number;
    totalUnread: number;
    dlqCount: number;
    contextCount: number;
  } {
    const ctxDir = path.join(this.baseDir, COMM_CONTEXTS_DIR);
    const contextCount = fs.existsSync(ctxDir)
      ? fs.readdirSync(ctxDir).filter(e => {
        try { return fs.statSync(path.join(ctxDir, e)).isDirectory(); }
        catch { return false; }
      }).length
      : 0;

    return {
      agents: this.registryCache.size + this.inactiveCache.size,
      activeAgents: this.registryCache.size,
      totalUnread: this.getTotalUnread(),
      dlqCount: this.getDLQCount(),
      contextCount,
    };
  }

  cleanup(): void {
    this.registryCache.clear();
    this.inactiveCache.clear();
  }
}
