import { Hono } from 'hono';
import { z } from 'zod';
import type { HubEngine } from './engine';
import type { EmailAdapter } from './email-adapter';
import { WebhookPayloadSchema, TriageRequestSchema, DraftRequestSchema, TRIAGE_CATEGORIES, MESSAGE_CHANNELS } from './types';
import { generate } from '../ai/router';

export function createCommunicationsHubRoutes(engine: HubEngine, emailAdapter?: EmailAdapter): Hono {
  const app = new Hono();

  app.get('/health', (c) => {
    const stats = engine.getStats();
    return c.json({ status: 'ok', ...stats });
  });

  app.get('/inbox', (c) => {
    const channel = c.req.query('channel') as typeof MESSAGE_CHANNELS[number] | undefined;
    const triage = c.req.query('triage') as typeof TRIAGE_CATEGORIES[number] | undefined;
    const limit = parseInt(c.req.query('limit') || '50', 10);
    const since = c.req.query('since');

    if (channel && !MESSAGE_CHANNELS.includes(channel)) {
      return c.json({ error: `Invalid channel. Must be one of: ${MESSAGE_CHANNELS.join(', ')}` }, 400);
    }
    if (triage && !TRIAGE_CATEGORIES.includes(triage)) {
      return c.json({ error: `Invalid triage category. Must be one of: ${TRIAGE_CATEGORIES.join(', ')}` }, 400);
    }

    const messages = engine.getInbox({ channel, triage, limit: Math.min(limit, 200), since });
    return c.json({ messages, count: messages.length });
  });

  app.get('/inbox/:id', (c) => {
    const message = engine.getMessage(c.req.param('id'));
    if (!message) return c.json({ error: 'message_not_found' }, 404);
    return c.json(message);
  });

  app.post('/inbox/:id/read', (c) => {
    const message = engine.markRead(c.req.param('id'));
    if (!message) return c.json({ error: 'message_not_found' }, 404);
    return c.json(message);
  });

  app.post('/triage', async (c) => {
    try {
      const body = await c.req.json();
      const parsed = TriageRequestSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }

      const results: Array<{ messageId: string; triage: { category: string; confidence: number; reasoning: string } }> = [];

      for (const messageId of parsed.data.messageIds) {
        const message = engine.getMessage(messageId);
        if (!message) {
          results.push({ messageId, triage: { category: 'unknown', confidence: 0, reasoning: 'message not found' } });
          continue;
        }

        const systemPrompt = engine.getConfig().triagePrompt || 'You are an inbox triage assistant. Classify the following message into: critical (immediate attention, financial/security/outage), important (needs attention today), normal (this week), low (batch/reference). Respond with JSON: {"category": "...", "confidence": 0.0-1.0, "reasoning": "..."}';

        const userPrompt = `From: ${message.from}\nSubject: ${message.subject}\nContent: ${message.content}\n\nClassify this message's urgency.`;

        try {
          const response = await generate(userPrompt, systemPrompt, engine.getConfig().aiModel, undefined, {
            taskType: 'reasoning',
            agentId: 'communications-hub',
            actionType: 'triage',
          });

          const parsedResponse = JSON.parse(response.content);
          const category = TRIAGE_CATEGORIES.includes(parsedResponse.category) ? parsedResponse.category : 'normal';

          const draftReply = parsed.data.autoDraft ? parsedResponse.draftReply || null : null;

          engine.updateTriage(messageId, category, parsedResponse.confidence || 0.5, parsedResponse.reasoning || '', draftReply || undefined);
          results.push({ messageId, triage: { category, confidence: parsedResponse.confidence || 0.5, reasoning: parsedResponse.reasoning || '' } });
        } catch {
          engine.updateTriage(messageId, 'normal', 0.5, 'AI triage failed, defaulted to normal');
          results.push({ messageId, triage: { category: 'normal', confidence: 0.5, reasoning: 'AI triage failed' } });
        }
      }

      return c.json({ results, count: results.length });
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/draft', async (c) => {
    try {
      const body = await c.req.json();
      const parsed = DraftRequestSchema.safeParse(body);
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }

      const message = engine.getMessage(parsed.data.messageId);
      if (!message) return c.json({ error: 'message_not_found' }, 404);

      const systemPrompt = engine.getConfig().draftPrompt || `You are a business communication assistant. Draft a ${parsed.data.tone} reply to the following message. Respond with JSON: {"draftReply": "...your draft..."}`;

      const userPrompt = `From: ${message.from}\nSubject: ${message.subject}\nContent: ${message.content}\n\n${parsed.data.instructions ? `Additional instructions: ${parsed.data.instructions}\n\n` : ''}Draft a ${parsed.data.tone} reply.`;

      try {
        const response = await generate(userPrompt, systemPrompt, engine.getConfig().aiModel, undefined, {
          taskType: 'reasoning',
          agentId: 'communications-hub',
          actionType: 'draft',
        });

        const parsedResponse = JSON.parse(response.content);
        const draftText = parsedResponse.draftReply || response.content;

        const updated = engine.setDraftReply(parsed.data.messageId, draftText);
        return c.json({ messageId: parsed.data.messageId, draft: draftText, updated });
      } catch {
        return c.json({ error: 'ai_draft_failed' }, 500);
      }
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/webhook/:channel', async (c) => {
    try {
      const channel = c.req.param('channel') as typeof MESSAGE_CHANNELS[number];
      if (!MESSAGE_CHANNELS.includes(channel)) {
        return c.json({ error: `Invalid channel. Must be one of: ${MESSAGE_CHANNELS.join(', ')}` }, 400);
      }

      const body = await c.req.json();
      const parsed = WebhookPayloadSchema.safeParse({ ...body, channel });
      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }

      const message = engine.ingest(parsed.data);
      return c.json({ message, id: message.id }, 201);
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.post('/send', async (c) => {
    if (!emailAdapter) {
      return c.json({ error: 'email_adapter_not_configured' }, 501);
    }

    try {
      const body = await c.req.json();
      const parsed = z.object({
        to: z.string().email(),
        subject: z.string().min(1),
        body: z.string().min(1),
        cc: z.string().email().optional(),
        bcc: z.string().email().optional(),
      }).safeParse(body);

      if (!parsed.success) {
        return c.json({ error: parsed.error.message }, 400);
      }

      const result = await emailAdapter.sendEmail({ ...parsed.data, contentType: 'text/plain' });
      if (!result.success) {
        return c.json({ error: result.error }, 502);
      }
      return c.json(result, 201);
    } catch {
      return c.json({ error: 'invalid_request_body' }, 400);
    }
  });

  app.get('/history', (c) => {
    const since = c.req.query('since');
    const channel = c.req.query('channel') as typeof MESSAGE_CHANNELS[number] | undefined;
    const limit = parseInt(c.req.query('limit') || '100', 10);

    if (channel && !MESSAGE_CHANNELS.includes(channel)) {
      return c.json({ error: `Invalid channel. Must be one of: ${MESSAGE_CHANNELS.join(', ')}` }, 400);
    }

    const entries = engine.getHistory(since, channel, Math.min(limit, 500));
    return c.json({ entries, count: entries.length });
  });

  app.get('/config', (c) => {
    return c.json(engine.getConfig());
  });

  app.get('/stats', (c) => {
    return c.json(engine.getStats());
  });

  return app;
}
