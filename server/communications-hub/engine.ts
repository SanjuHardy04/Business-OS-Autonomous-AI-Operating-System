import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import type { InboxMessage, TriageCategory, HubConfig, InboxFilter, WebhookPayload } from './types';
import { InboxMessageSchema, HubConfigSchema, InboxFilterSchema, DEFAULT_HUB_CONFIG, generateInboxMessageId } from './types';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJSONLines<T>(filePath: string, parser: z.ZodType<T>): T[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    const results: T[] = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        results.push(parser.parse(parsed));
      } catch {
        continue;
      }
    }
    return results;
  } catch {
    return [];
  }
}

function appendJSONLine(filePath: string, data: unknown): boolean {
  try {
    ensureDir(path.dirname(filePath));
    const line = JSON.stringify(data) + '\n';
    fs.appendFileSync(filePath, line, 'utf-8');
    return true;
  } catch {
    return false;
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

function readJSON<T>(filePath: string): T | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export class HubEngine {
  private baseDir: string;
  private config: HubConfig;
  private inboxCache: InboxMessage[] | null = null;

  constructor(dataDir: string, config?: Partial<HubConfig>) {
    this.baseDir = path.join(dataDir, 'communications-hub', 'v1');
    this.config = HubConfigSchema.parse({ ...DEFAULT_HUB_CONFIG, ...config });
    ensureDir(this.baseDir);
  }

  getConfig(): HubConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<HubConfig>): HubConfig {
    this.config = HubConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  private inboxFile(): string {
    return path.join(this.baseDir, 'inbox.jsonl');
  }

  private historyFile(): string {
    return path.join(this.baseDir, 'history.jsonl');
  }

  private configFile(): string {
    return path.join(this.baseDir, 'config.json');
  }

  private loadInbox(): InboxMessage[] {
    if (this.inboxCache) return this.inboxCache;
    this.inboxCache = readJSONLines(this.inboxFile(), InboxMessageSchema);
    return this.inboxCache;
  }

  invalidateCache(): void {
    this.inboxCache = null;
  }

  getInbox(filter?: InboxFilter): InboxMessage[] {
    let messages = this.loadInbox();
    if (!filter) return messages.slice().reverse();

    const parsed = InboxFilterSchema.parse(filter);

    if (parsed.channel) {
      messages = messages.filter(m => m.channel === parsed.channel);
    }

    if (parsed.triage) {
      messages = messages.filter(m => m.triage?.category === parsed.triage);
    }

    if (parsed.since) {
      const sinceDate = new Date(parsed.since).getTime();
      messages = messages.filter(m => new Date(m.receivedAt).getTime() >= sinceDate);
    }

    messages.sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());

    if (parsed.limit && parsed.limit > 0) {
      messages = messages.slice(0, parsed.limit);
    }

    return messages;
  }

  getMessage(messageId: string): InboxMessage | null {
    const messages = this.loadInbox();
    return messages.find(m => m.id === messageId) ?? null;
  }

  ingest(payload: WebhookPayload): InboxMessage {
    const message: InboxMessage = {
      id: generateInboxMessageId(),
      channel: payload.channel,
      from: payload.from,
      subject: payload.subject,
      content: payload.content,
      contentType: payload.contentType,
      metadata: payload.metadata ?? null,
      receivedAt: new Date().toISOString(),
      triage: null,
      readAt: null,
    };

    const parsed = InboxMessageSchema.parse(message);
    appendJSONLine(this.inboxFile(), parsed);
    appendJSONLine(this.historyFile(), { ...parsed, event: 'ingested' });
    this.inboxCache = null;
    return parsed;
  }

  updateTriage(messageId: string, category: TriageCategory, confidence: number, reasoning: string, draftReply?: string): InboxMessage | null {
    const messages = this.loadInbox();
    const index = messages.findIndex(m => m.id === messageId);
    if (index === -1) return null;

    const updated: InboxMessage = {
      ...messages[index],
      triage: {
        category,
        confidence,
        reasoning,
        triagedAt: new Date().toISOString(),
        draftReply: draftReply ?? null,
      },
    };

    const parsed = InboxMessageSchema.parse(updated);
    messages[index] = parsed;
    this.writeInbox(messages);
    appendJSONLine(this.historyFile(), { ...parsed, event: 'triaged' });
    return parsed;
  }

  markRead(messageId: string): InboxMessage | null {
    const messages = this.loadInbox();
    const index = messages.findIndex(m => m.id === messageId);
    if (index === -1) return null;

    messages[index] = { ...messages[index], readAt: new Date().toISOString() };
    this.writeInbox(messages);
    return messages[index];
  }

  setDraftReply(messageId: string, draft: string): InboxMessage | null {
    const messages = this.loadInbox();
    const index = messages.findIndex(m => m.id === messageId);
    if (index === -1) return null;

    const existing = messages[index];
    const updated: InboxMessage = {
      ...existing,
      triage: existing.triage
        ? { ...existing.triage, draftReply: draft }
        : { category: 'normal', confidence: 0, reasoning: '', triagedAt: new Date().toISOString(), draftReply: draft },
    };

    messages[index] = InboxMessageSchema.parse(updated);
    this.writeInbox(messages);
    return messages[index];
  }

  getHistory(since?: string, channel?: string, limit: number = 100): Record<string, unknown>[] {
    let entries = readJSONLines<Record<string, unknown>>(this.historyFile(), z.record(z.string(), z.unknown()));
    if (since) {
      const sinceDate = new Date(since).getTime();
      entries = entries.filter(e => {
        const ts = (e as any).receivedAt;
        return ts && new Date(ts).getTime() >= sinceDate;
      });
    }
    if (channel) {
      entries = entries.filter(e => (e as any).channel === channel);
    }
    entries.sort((a, b) => {
      const ta = (a as any).receivedAt || '';
      const tb = (b as any).receivedAt || '';
      return tb.localeCompare(ta);
    });
    return entries.slice(0, limit);
  }

  private writeInbox(messages: InboxMessage[]): void {
    const lines = messages.map(m => JSON.stringify(m)).join('\n') + '\n';
    try {
      ensureDir(path.dirname(this.inboxFile()));
      fs.writeFileSync(this.inboxFile(), lines, 'utf-8');
    } catch {
      return;
    }
    this.inboxCache = messages;
  }

  getUnreadCount(): number {
    return this.loadInbox().filter(m => m.readAt === null).length;
  }

  getStats(): { total: number; unread: number; byChannel: Record<string, number>; byTriage: Record<string, number> } {
    const messages = this.loadInbox();
    const byChannel: Record<string, number> = {};
    const byTriage: Record<string, number> = {};
    let unread = 0;

    for (const m of messages) {
      byChannel[m.channel] = (byChannel[m.channel] || 0) + 1;
      const cat = m.triage?.category || 'untriaged';
      byTriage[cat] = (byTriage[cat] || 0) + 1;
      if (m.readAt === null) unread++;
    }

    return { total: messages.length, unread, byChannel, byTriage };
  }
}
