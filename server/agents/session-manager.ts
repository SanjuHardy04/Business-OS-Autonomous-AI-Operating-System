import { randomBytes } from 'crypto';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync, mkdirSync } from 'fs';

const SQLite: typeof import('bun:sqlite') = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('bun:sqlite');
  } catch {
    return null as any;
  }
})();

export interface SessionMessage {
  id?: number;
  sessionId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  timestamp: string;
  tokenCount?: number;
  toolCalls?: unknown;
  toolResults?: unknown;
}

export interface SessionRecord {
  id: string;
  agentId: string;
  status: 'active' | 'paused' | 'completed' | 'errored';
  state: Record<string, unknown>;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  turnCount: number;
  totalTokens: number;
}

function makeId(): string {
  const ts = Date.now().toString(36);
  const rand = randomBytes(3).toString('hex');
  return `ses-${ts}-${rand}`;
}

function now(): string {
  return new Date().toISOString();
}

export class SessionManager {
  private db: any;
  private useMemory: boolean;
  private memorySessions: Map<string, SessionRecord>;
  private memoryMessages: Map<string, SessionMessage[]>;
  private initPromise: Promise<void>;

  constructor(dbPath?: string) {
    this.useMemory = false;
    this.memorySessions = new Map();
    this.memoryMessages = new Map();

    if (SQLite) {
      const path = dbPath ?? (() => {
        const dir = join(homedir(), '.business-os', 'agents');
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        return join(dir, 'sessions.db');
      })();
      this.db = new SQLite.Database(path);
      this.initPromise = this.initDb();
    } else {
      this.useMemory = true;
      this.db = null;
      this.initPromise = Promise.resolve();
    }
  }

  private async initDb(): Promise<void> {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        state TEXT DEFAULT '{}',
        metadata TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        turn_count INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0
      )
    `);
    this.db.run(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        token_count INTEGER,
        tool_calls TEXT,
        tool_results TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      )
    `);
    this.db.run('PRAGMA journal_mode=WAL');
    this.db.run('PRAGMA foreign_keys=ON');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_sessions_agent ON sessions(agent_id)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions(updated_at)');
  }

  async ready(): Promise<void> {
    await this.initPromise;
  }

  createSession(agentId: string, metadata: Record<string, unknown> = {}): SessionRecord {
    const id = makeId();
    const ts = now();
    const record: SessionRecord = {
      id,
      agentId,
      status: 'active',
      state: {},
      metadata,
      createdAt: ts,
      updatedAt: ts,
      completedAt: null,
      turnCount: 0,
      totalTokens: 0,
    };

    if (this.useMemory) {
      this.memorySessions.set(id, record);
      this.memoryMessages.set(id, []);
    } else {
      this.db.run(
        'INSERT INTO sessions (id, agent_id, status, state, metadata, created_at, updated_at, turn_count, total_tokens) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, agentId, 'active', '{}', JSON.stringify(metadata), ts, ts, 0, 0],
      );
    }

    return record;
  }

  getSession(id: string): SessionRecord | null {
    if (this.useMemory) {
      return this.memorySessions.get(id) ?? null;
    }

    const row = this.db.query('SELECT * FROM sessions WHERE id = ?').get(id);
    if (!row) return null;
    return this.rowToSession(row);
  }

  appendMessage(
    sessionId: string,
    msg: Omit<SessionMessage, 'id' | 'sessionId' | 'timestamp'>,
  ): SessionMessage {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session "${sessionId}" not found`);

    const ts = now();
    const message: SessionMessage = {
      sessionId,
      role: msg.role,
      content: msg.content,
      timestamp: ts,
      tokenCount: msg.tokenCount,
      toolCalls: msg.toolCalls,
      toolResults: msg.toolResults,
    };

    if (this.useMemory) {
      const msgs = this.memoryMessages.get(sessionId) ?? [];
      message.id = msgs.length + 1;
      msgs.push(message);
      this.memoryMessages.set(sessionId, msgs);
    } else {
      this.db.run(
        'INSERT INTO messages (session_id, role, content, timestamp, token_count, tool_calls, tool_results) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [sessionId, msg.role, msg.content, ts, msg.tokenCount ?? null, msg.toolCalls ? JSON.stringify(msg.toolCalls) : null, msg.toolResults ? JSON.stringify(msg.toolResults) : null],
      );
      const row = this.db.query('SELECT last_insert_rowid() as id').get() as any;
      message.id = row.id;
    }

    this.touchSession(sessionId, { turnCount: session.turnCount + 1, totalTokens: session.totalTokens + (msg.tokenCount ?? 0) });

    return message;
  }

  getConversationHistory(sessionId: string, limit?: number): SessionMessage[] {
    if (this.useMemory) {
      const msgs = this.memoryMessages.get(sessionId) ?? [];
      return limit ? msgs.slice(-limit) : [...msgs];
    }

    const query = limit
      ? this.db.query('SELECT * FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT ?')
      : this.db.query('SELECT * FROM messages WHERE session_id = ? ORDER BY id ASC');
    const rows = limit ? query.all(sessionId, limit).reverse() : query.all(sessionId);
    return rows.map(this.rowToMessage);
  }

  saveState(sessionId: string, state: Record<string, unknown>): void {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session "${sessionId}" not found`);

    if (this.useMemory) {
      session.state = { ...state };
      this.memorySessions.set(sessionId, session);
    } else {
      this.db.run('UPDATE sessions SET state = ?, updated_at = ? WHERE id = ?', [JSON.stringify(state), now(), sessionId]);
    }
  }

  getState(sessionId: string): Record<string, unknown> | null {
    const session = this.getSession(sessionId);
    if (!session) return null;
    return session.state;
  }

  updateMetadata(sessionId: string, metadata: Record<string, unknown>): void {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session "${sessionId}" not found`);

    const merged = { ...session.metadata, ...metadata };
    if (this.useMemory) {
      session.metadata = merged;
      this.memorySessions.set(sessionId, session);
    } else {
      this.db.run('UPDATE sessions SET metadata = ?, updated_at = ? WHERE id = ?', [JSON.stringify(merged), now(), sessionId]);
    }
  }

  closeSession(sessionId: string, finalStatus: 'completed' | 'errored' = 'completed'): SessionRecord {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session "${sessionId}" not found`);

    const ts = now();
    if (this.useMemory) {
      session.status = finalStatus;
      session.completedAt = ts;
      session.updatedAt = ts;
      this.memorySessions.set(sessionId, session);
    } else {
      this.db.run(
        'UPDATE sessions SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?',
        [finalStatus, ts, ts, sessionId],
      );
    }

    return this.getSession(sessionId)!;
  }

  listSessions(agentId?: string, status?: string): SessionRecord[] {
    if (this.useMemory) {
      let sessions = [...this.memorySessions.values()];
      if (agentId) sessions = sessions.filter(s => s.agentId === agentId);
      if (status) sessions = sessions.filter(s => s.status === status);
      return sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    let query = 'SELECT * FROM sessions';
    const params: string[] = [];
    const conditions: string[] = [];

    if (agentId) {
      conditions.push('agent_id = ?');
      params.push(agentId);
    }
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' ORDER BY updated_at DESC';

    const rows = this.db.query(query).all(...params);
    return rows.map((r: any) => this.rowToSession(r));
  }

  getActiveSession(agentId: string): SessionRecord | null {
    const sessions = this.listSessions(agentId, 'active');
    return sessions[0] ?? null;
  }

  searchSessions(query: string): Array<{ session: SessionRecord; snippet: string }> {
    if (this.useMemory) {
      const results: Array<{ session: SessionRecord; snippet: string }> = [];
      for (const [id, session] of this.memorySessions) {
        const msgs = this.memoryMessages.get(id) ?? [];
        for (const msg of msgs) {
          if (msg.content.toLowerCase().includes(query.toLowerCase())) {
            results.push({
              session,
              snippet: msg.content.slice(0, 200),
            });
            break;
          }
        }
      }
      return results;
    }

    const rows = this.db.query(`
      SELECT DISTINCT s.*, m.content as snippet
      FROM sessions s
      JOIN messages m ON m.session_id = s.id
      WHERE m.content LIKE ?
      ORDER BY s.updated_at DESC
      LIMIT 50
    `).all(`%${query}%`);

    return rows.map((r: any) => ({
      session: this.rowToSession(r),
      snippet: r.snippet?.slice(0, 200) ?? '',
    }));
  }

  deleteSession(id: string): boolean {
    const session = this.getSession(id);
    if (!session) return false;

    if (this.useMemory) {
      this.memorySessions.delete(id);
      this.memoryMessages.delete(id);
    } else {
      this.db.run('DELETE FROM sessions WHERE id = ?', [id]);
    }

    return true;
  }

  getActiveSessionCount(agentId: string): number {
    if (this.useMemory) {
      return [...this.memorySessions.values()].filter(s => s.agentId === agentId && s.status === 'active').length;
    }

    const row = this.db.query('SELECT COUNT(*) as count FROM sessions WHERE agent_id = ? AND status = ?').get(agentId, 'active') as any;
    return row.count;
  }

  private touchSession(id: string, updates: { turnCount: number; totalTokens: number }): void {
    if (this.useMemory) {
      const session = this.memorySessions.get(id);
      if (session) {
        session.turnCount = updates.turnCount;
        session.totalTokens = updates.totalTokens;
        session.updatedAt = now();
      }
    } else {
      this.db.run(
        'UPDATE sessions SET turn_count = ?, total_tokens = ?, updated_at = ? WHERE id = ?',
        [updates.turnCount, updates.totalTokens, now(), id],
      );
    }
  }

  private rowToSession(row: any): SessionRecord {
    return {
      id: row.id,
      agentId: row.agent_id,
      status: row.status,
      state: this.safeJson(row.state),
      metadata: this.safeJson(row.metadata),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at ?? null,
      turnCount: row.turn_count ?? 0,
      totalTokens: row.total_tokens ?? 0,
    };
  }

  private rowToMessage(row: any): SessionMessage {
    return {
      id: row.id,
      sessionId: row.session_id,
      role: row.role,
      content: row.content,
      timestamp: row.timestamp,
      tokenCount: row.token_count ?? undefined,
      toolCalls: row.tool_calls ? this.safeJson(row.tool_calls) : undefined,
      toolResults: row.tool_results ? this.safeJson(row.tool_results) : undefined,
    };
  }

  private safeJson(str: string): any {
    try {
      return JSON.parse(str);
    } catch {
      return {};
    }
  }
}

export const sessionManager = new SessionManager();
