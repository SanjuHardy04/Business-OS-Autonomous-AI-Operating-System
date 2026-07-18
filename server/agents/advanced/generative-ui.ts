import { randomUUID } from 'crypto';
import {
  UiComponentSchema,
  UiSessionSchema,
  UiStreamEventSchema,
  CreateSessionInputSchema,
  type UiComponent,
  type UiSession,
  type UiSessionStatus,
  type UiStreamEvent,
} from './generative-ui-types';

const SESSION_TIMEOUT_MS = 5 * 60 * 1000;

interface SessionEntry {
  session: UiSession;
  controllers: Set<ReadableStreamController<Uint8Array>>;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
}

export class GenerativeUiEngine {
  private sessions = new Map<string, SessionEntry>();

  createSession(agentId: string): UiSession {
    const parsed = CreateSessionInputSchema.parse({ agentId });
    const now = Date.now();
    const session: UiSession = UiSessionSchema.parse({
      id: randomUUID(),
      agentId: parsed.agentId,
      schema: null,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    this.sessions.set(session.id, { session, controllers: new Set(), timeoutHandle: null });
    this.resetTimeout(session.id);
    return session;
  }

  render(sessionId: string, schema: UiComponent): UiSession {
    const entry = this.sessions.get(sessionId);
    if (!entry) {
      throw new Object({ message: `Session not found: ${sessionId}`, statusCode: 404 });
    }
    if (entry.session.status !== 'active') {
      throw new Object({ message: `Session ${sessionId} is ${entry.session.status}`, statusCode: 409 });
    }

    const validated = UiComponentSchema.parse(schema);
    const now = Date.now();
    entry.session = {
      ...entry.session,
      schema: validated,
      updatedAt: now,
    };

    this.resetTimeout(sessionId);
    this.broadcast(sessionId, { type: 'schema_update', sessionId, timestamp: now, data: validated });
    return entry.session;
  }

  getSession(sessionId: string): UiSession | undefined {
    return this.sessions.get(sessionId)?.session;
  }

  listSessions(): UiSession[] {
    return Array.from(this.sessions.values()).map(e => e.session);
  }

  listSessionsByAgent(agentId: string): UiSession[] {
    return Array.from(this.sessions.values())
      .filter(e => e.session.agentId === agentId)
      .map(e => e.session);
  }

  destroySession(sessionId: string): boolean {
    const entry = this.sessions.get(sessionId);
    if (!entry) return false;

    this.closeControllers(entry.controllers);
    if (entry.timeoutHandle) clearTimeout(entry.timeoutHandle);

    const now = Date.now();
    entry.session = { ...entry.session, status: 'closed' as UiSessionStatus, updatedAt: now };
    this.broadcast(sessionId, { type: 'session_closed', sessionId, timestamp: now });

    this.sessions.delete(sessionId);
    return true;
  }

  stream(sessionId: string): ReadableStream<Uint8Array> {
    const entry = this.sessions.get(sessionId);
    if (!entry) {
      throw new Object({ message: `Session not found: ${sessionId}`, statusCode: 404 });
    }

    let closed = false;
    let streamController: ReadableStreamController<Uint8Array> | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        streamController = controller;
        entry.controllers.add(controller);

        const heartbeat = setInterval(() => {
          if (closed) { clearInterval(heartbeat); return; }
          try {
            const event = UiStreamEventSchema.parse({
              type: 'heartbeat',
              sessionId,
              timestamp: Date.now(),
            });
            controller.enqueue(new TextEncoder().encode(formatSse('heartbeat', event)));
          } catch {
            clearInterval(heartbeat);
          }
        }, 15000);

        // Send current schema immediately on connect
        if (entry.session.schema) {
          const event = UiStreamEventSchema.parse({
            type: 'schema_update',
            sessionId,
            timestamp: Date.now(),
            data: entry.session.schema,
          });
          try { controller.enqueue(new TextEncoder().encode(formatSse('schema_update', event))); } catch {}
        }
      },
      cancel: () => {
        closed = true;
        if (streamController) {
          entry.controllers.delete(streamController);
        }
      },
    });

    return stream;
  }

  getSessionCount(): number {
    return this.sessions.size;
  }

  cleanup(): void {
    const now = Date.now();
    for (const [id, entry] of this.sessions) {
      if (entry.session.status !== 'active') {
        this.destroySession(id);
        continue;
      }
      if (now - entry.session.updatedAt > SESSION_TIMEOUT_MS) {
        const entry2 = this.sessions.get(id);
        if (entry2) {
          entry2.session = { ...entry2.session, status: 'closed' as UiSessionStatus, updatedAt: now };
          this.broadcast(id, { type: 'session_closed', sessionId: id, timestamp: now });
          this.closeControllers(entry2.controllers);
          if (entry2.timeoutHandle) clearTimeout(entry2.timeoutHandle);
          this.sessions.delete(id);
        }
      }
    }
  }

  // ─── Private ──────────────────────────────────────────────────

  private broadcast(sessionId: string, raw: Omit<UiStreamEvent, 'sessionId' | 'timestamp'> & { sessionId: string; timestamp: number }): void {
    const entry = this.sessions.get(sessionId);
    if (!entry) return;
    const event = UiStreamEventSchema.parse(raw);
    const encoded = new TextEncoder().encode(formatSse(event.type, event));
    for (const controller of entry.controllers) {
      try { controller.enqueue(encoded); } catch { entry.controllers.delete(controller); }
    }
  }

  private closeControllers(controllers: Set<ReadableStreamController<Uint8Array>>): void {
    for (const c of controllers) {
      try { c.close(); } catch {}
    }
    controllers.clear();
  }

  private resetTimeout(sessionId: string): void {
    const entry = this.sessions.get(sessionId);
    if (!entry) return;
    if (entry.timeoutHandle) clearTimeout(entry.timeoutHandle);
    entry.timeoutHandle = setTimeout(() => {
      this.destroySession(sessionId);
    }, SESSION_TIMEOUT_MS);
  }
}

function formatSse(eventType: string, data: unknown): string {
  return `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
}

export const generativeUiEngine = new GenerativeUiEngine();
