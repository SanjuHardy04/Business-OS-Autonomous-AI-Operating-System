import { Hono } from 'hono';
import { receiveEvent } from '../contract/receiver';
import { createHandler } from '../lib/BaseRouter';

const app = new Hono();

app.post('/event', createHandler(async (c) => {
  const body = await c.req.json();
  const result = await receiveEvent(body);
  if (!result.ok) {
    const status =
      result.code === 'RATE_LIMITED' ? 429 :
      result.code === 'PAYLOAD_TOO_LARGE' ? 413 :
      result.code === 'AUTH_FAILED' ? 401 :
      result.code === 'DUPLICATE' ? 409 :
      result.code === 'UNSUPPORTED_EVENT' ? 422 :
      400;
    return c.json(result, status as any);
  }
  return c.json(result, 201);
}));

export default app;
