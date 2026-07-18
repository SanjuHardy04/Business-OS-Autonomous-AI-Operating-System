import { Hono } from 'hono';
import { gatewayEngine } from '../agents/infra/api-gateway';
import type { StreamEvent } from '../agents/stream-types';
import type { ServerWebSocket } from 'bun';

const app = new Hono();

type WSData = { agentId: string };
type WS = ServerWebSocket<WSData>;

app.post('/run', async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (typeof body.agentId !== 'string' || !body.agentId) return c.json({ error: 'agentId is required' }, 400);
  if (typeof body.task !== 'string' || !body.task) return c.json({ error: 'task is required' }, 400);

  const headers = new Headers({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        try { controller.enqueue(new TextEncoder().encode(line)); } catch { }
      };

      try {
        const { runId, promise, abort } = gatewayEngine.runAgentStream(
          {
            agentId: body.agentId as string,
            task: body.task as string,
            model: typeof body.model === 'string' ? body.model : undefined,
            maxIterations: typeof body.maxIterations === 'number' ? body.maxIterations : undefined,
            systemPrompt: typeof body.systemPrompt === 'string' ? body.systemPrompt : undefined,
          },
          (event: StreamEvent) => {
            if (event.type === 'done') return;
            const { timestamp, iteration, agentId, runId: _rid, ...rest } = event as any;
            sendEvent(event.type, { runId, ...rest });
          },
          c.req.raw.signal,
        );

        sendEvent('run_start', { runId, agentId: body.agentId, task: body.task });

        const result = await promise;

        sendEvent('run_complete', {
          runId,
          reason: result.stoppedReason,
          finalContent: result.finalContent,
          totalIterations: result.iterations,
          totalToolCalls: result.toolCalls,
          totalToolErrors: result.toolErrors,
          totalDurationMs: result.duration,
        });
      } catch (err) {
        sendEvent('error', { message: (err as Error)?.message || 'Run failed' });
      }
    },
  });

  return c.newResponse(stream, { headers });
});

app.get('/status/:runId', (c) => {
  const { runId } = c.req.param();
  const task = gatewayEngine.getTask(runId);
  if (!task) return c.json({ error: 'Task not found' }, 404);
  return c.json(task);
});

app.delete('/runs/:runId', (c) => {
  const { runId } = c.req.param();
  const cancelled = gatewayEngine.cancelTask(runId);
  if (!cancelled) {
    const task = gatewayEngine.getTask(runId);
    if (!task) return c.json({ error: 'Task not found' }, 404);
    return c.json({ error: `Task already ${task.status}` }, 409);
  }
  return c.json({ runId, status: 'cancelled' });
});

app.get('/stats', (c) => {
  return c.json(gatewayEngine.getStats());
});

const activeWsRuns = new Map<WS, { runId: string; abort: () => void }>();

export function handleWsOpen(ws: WS): void {
  ws.send(JSON.stringify({ type: 'connected', agentId: ws.data.agentId }));
}

export function handleWsMessage(ws: WS, raw: string | Buffer): void {
  let msg: { type: string; task?: string; model?: string; maxIterations?: number; systemPrompt?: string };
  try {
    msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString());
  } catch {
    ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
    return;
  }

  if (msg.type === 'run') {
    if (activeWsRuns.has(ws)) {
      ws.send(JSON.stringify({ type: 'error', message: 'Already running a task on this connection' }));
      return;
    }
    if (!msg.task) {
      ws.send(JSON.stringify({ type: 'error', message: 'task is required' }));
      return;
    }

    const abortController = new AbortController();
    const handle = gatewayEngine.runAgentStream(
      {
        agentId: ws.data.agentId,
        task: msg.task,
        model: msg.model,
        maxIterations: msg.maxIterations,
        systemPrompt: msg.systemPrompt,
      },
      (event: StreamEvent) => {
        if (event.type === 'done') return;
        const { timestamp, iteration, agentId, runId: _rid, ...rest } = event as any;
        ws.send(JSON.stringify({ type: event.type, ...rest }));
      },
      abortController.signal,
    );

    activeWsRuns.set(ws, { runId: handle.runId, abort: handle.abort });
    ws.send(JSON.stringify({ type: 'run_start', runId: handle.runId, agentId: ws.data.agentId, task: msg.task }));

    handle.promise.finally(() => {
      activeWsRuns.delete(ws);
    });
  }

  if (msg.type === 'cancel') {
    const active = activeWsRuns.get(ws);
    if (!active) {
      ws.send(JSON.stringify({ type: 'error', message: 'No active task to cancel' }));
      return;
    }
    active.abort();
    ws.send(JSON.stringify({ type: 'cancelled', runId: active.runId }));
    activeWsRuns.delete(ws);
  }

  if (msg.type === 'status') {
    const active = activeWsRuns.get(ws);
    ws.send(JSON.stringify({
      type: 'status',
      running: !!active,
      runId: active?.runId || null,
    }));
  }
}

export function handleWsClose(ws: WS): void {
  const active = activeWsRuns.get(ws);
  if (active) {
    active.abort();
    activeWsRuns.delete(ws);
  }
}

export default app;
