import { Hono } from 'hono';
import { ServerWebSocket } from 'bun';
import { VoicePipelineEngine } from '../agents/pipeline/voice-pipeline';
import { VoiceWsMessageSchema } from '../agents/pipeline/voice-types';
import type { VoiceWsMessage, VoicePipelineStatus } from '../agents/pipeline/voice-types';

const app = new Hono();

// ─── Singleton Engine ──────────────────────────────────────────────

const engine = new VoicePipelineEngine();
const SESSION_RUNS = new Map<string, AbortController>();

// ─── REST Routes ───────────────────────────────────────────────────

app.post('/sessions', async (c) => {
  const { agentId, config } = await c.req.json() as { agentId?: string; config?: Record<string, unknown> };
  if (!agentId || typeof agentId !== 'string') {
    return c.json({ error: 'agentId is required' }, 400);
  }
  try {
    const session = engine.createSession(agentId, config as any);
    return c.json({ sessionId: session.id, agentId: session.agentId, status: session.status }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to create session' }, 429);
  }
});

app.delete('/sessions/:sessionId', (c) => {
  const sessionId = c.req.param('sessionId');
  const session = engine.getSession(sessionId);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  const run = SESSION_RUNS.get(sessionId);
  if (run) { run.abort(); SESSION_RUNS.delete(sessionId); }
  engine.destroySession(sessionId);
  return c.json({ status: 'destroyed' });
});

app.get('/sessions/:sessionId', (c) => {
  const sessionId = c.req.param('sessionId');
  const session = engine.getSession(sessionId);
  if (!session) return c.json({ error: 'Session not found' }, 404);
  return c.json({
    sessionId: session.id,
    agentId: session.agentId,
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    transcriptCount: session.transcriptHistory.length,
    errorCount: session.errorCount,
  });
});

app.get('/sessions', (c) => {
  const sessions = engine.listSessions().map(s => ({
    sessionId: s.id, agentId: s.agentId,
    status: s.status, createdAt: s.createdAt,
  }));
  return c.json({ sessions, count: sessions.length });
});

app.post('/sessions/:sessionId/pipeline', async (c) => {
  const sessionId = c.req.param('sessionId');
  const session = engine.getSession(sessionId);
  if (!session) return c.json({ error: 'Session not found' }, 404);

  const body = await c.req.parseBody();
  const audioFile = body as any;
  const audioBytes = audioFile?.audio instanceof File
    ? new Uint8Array(await audioFile.audio.arrayBuffer())
    : new Uint8Array(0);

  const result = await engine.runPipeline(sessionId, audioBytes);
  return c.json({
    sessionId: result.sessionId,
    status: result.status,
    transcript: result.transcript,
    totalDurationMs: result.totalDurationMs,
    audioSize: result.audioOutput?.byteLength ?? 0,
    error: result.error,
  });
});

app.get('/health', async (c) => {
  const h = await engine.health();
  return c.json(h);
});

export default app;

// ─── WebSocket Types ───────────────────────────────────────────────

type WSData = { agentId: string };
type WS = ServerWebSocket<WSData>;

function getOrCreateWsSession(ws: WS): string | null {
  const agentId = ws.data.agentId;
  let session = engine.listSessions().find(s => s.agentId === agentId && s.status === 'idle');
  if (!session) {
    try {
      session = engine.createSession(agentId);
    } catch {
      return null;
    }
  }
  return session.id;
}

export function handleVoiceWsOpen(ws: WS): void {
  const sessionId = getOrCreateWsSession(ws);
  if (!sessionId) {
    ws.send(JSON.stringify({
      type: 'error', sessionId: '',
      payload: { message: 'Max sessions reached' },
      timestamp: Date.now(),
    }));
    ws.close(1011, 'Max sessions reached');
    return;
  }
  ws.send(JSON.stringify({
    type: 'session_state', sessionId,
    payload: { status: 'idle', agentId: ws.data.agentId, elapsedMs: 0, transcriptCount: 0, errorCount: 0 },
    timestamp: Date.now(),
  }));
}

export async function handleVoiceWsMessage(ws: WS, raw: string | Buffer): Promise<void> {
  const sessionId = getOrCreateWsSession(ws);
  if (!sessionId) return;

  if (typeof raw !== 'string') {
    const audio = new Uint8Array(raw as Buffer);
    const transcript = await engine.ingestAudio(sessionId, audio);
    if (transcript !== null) {
      ws.send(JSON.stringify({ type: 'transcript', sessionId, payload: { text: transcript }, timestamp: Date.now() }));
      const audioOut = await engine.synthesizeSpeech(sessionId, transcript).catch(() => null);
      if (audioOut && audioOut.byteLength > 0) {
        ws.send(JSON.stringify({ type: 'synthesis', sessionId, payload: { size: audioOut.byteLength }, timestamp: Date.now() }));
      }
    }
    return;
  }

  let msg: VoiceWsMessage;
  try {
    msg = VoiceWsMessageSchema.parse(JSON.parse(raw));
  } catch {
    ws.send(JSON.stringify({ type: 'error', sessionId, payload: { message: 'Invalid message format' }, timestamp: Date.now() }));
    return;
  }

  switch (msg.type) {
    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', sessionId, timestamp: Date.now() }));
      break;
    case 'stop_session':
      engine.destroySession(sessionId);
      ws.send(JSON.stringify({ type: 'session_state', sessionId, payload: { status: 'done' }, timestamp: Date.now() }));
      break;
    default:
      break;
  }
}

export function handleVoiceWsClose(ws: WS): void {
  for (const s of engine.listSessions()) {
    if (s.agentId === ws.data.agentId) {
      engine.destroySession(s.id);
    }
  }
}
