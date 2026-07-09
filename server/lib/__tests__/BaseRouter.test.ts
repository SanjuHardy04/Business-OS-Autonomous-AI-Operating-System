import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { Hono } from 'hono';
import { z } from 'zod';
import { ApiError } from '../ApiError';
import { createHandler, parseBody, validateBody, safeInt, paginationParams } from '../BaseRouter';
import type { Context } from 'hono';

describe('createHandler', () => {
  let app: Hono;

  beforeAll(() => {
    app = new Hono();

    app.get('/success', createHandler((c) => {
      return c.json({ message: 'ok' });
    }));

    app.get('/api-error', createHandler(() => {
      throw ApiError.notFound('Item', '42');
    }));

    app.get('/zod-error', createHandler(() => {
      const schema = z.object({ name: z.string() });
      schema.parse({ name: 123 });
      return Response.json({});
    }));

    app.get('/generic-error', createHandler(() => {
      throw new Error('something went wrong');
    }));

    app.get('/conflict', createHandler(() => {
      throw ApiError.conflict('Item already exists');
    }));

    app.post('/validate', createHandler(async (c) => {
      const data = await validateBody(c, z.object({
        name: z.string().min(1),
        age: z.number().int().positive(),
      }));
      return c.json(data, 201);
    }));
  });

  test('successful handler returns 200 with JSON', async () => {
    const res = await app.request('/success');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toBe('ok');
  });

  test('ApiError.notFound returns 404 with error details', async () => {
    const res = await app.request('/api-error');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toBe('Item not found: 42');
    expect(body.code).toBe('NOT_FOUND');
    expect(body.statusCode).toBe(404);
  });

  test('ApiError.conflict returns 409', async () => {
    const res = await app.request('/conflict');
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('Item already exists');
    expect(body.code).toBe('CONFLICT');
  });

  test('ZodError returns 400 with validation details', async () => {
    const res = await app.request('/zod-error');
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
    expect(body.details).toBeDefined();
  });

  test('generic Error returns 500', async () => {
    const res = await app.request('/generic-error');
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Internal server error');
  });

  test('validateBody with valid data returns 201', async () => {
    const res = await app.request('/validate', {
      method: 'POST',
      body: JSON.stringify({ name: 'test', age: 25 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.name).toBe('test');
    expect(body.age).toBe(25);
  });

  test('validateBody with invalid data returns 400', async () => {
    const res = await app.request('/validate', {
      method: 'POST',
      body: JSON.stringify({ name: '', age: -1 }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
  });

  test('validateBody with invalid JSON returns 400', async () => {
    const res = await app.request('/validate', {
      method: 'POST',
      body: 'not json',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Invalid JSON body');
  });
});

describe('safeInt', () => {
  test('returns default for undefined', () => {
    expect(safeInt(undefined, 50)).toBe(50);
  });

  test('parses valid integer string', () => {
    expect(safeInt('42', 50)).toBe(42);
  });

  test('returns default for NaN', () => {
    expect(safeInt('abc', 10)).toBe(10);
  });

  test('clamps below minimum', () => {
    expect(safeInt('-5', 10, 0)).toBe(0);
  });

  test('clamps above maximum', () => {
    expect(safeInt('999', 50, 1, 200)).toBe(200);
  });
});

describe('parseBody', () => {
  test('returns parsed JSON for valid body', async () => {
    const app = new Hono();
    app.post('/test', async (c) => {
      const body = await parseBody(c);
      return c.json({ body });
    });

    const res = await app.request('/test', {
      method: 'POST',
      body: JSON.stringify({ key: 'value' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json();
    expect(data.body.key).toBe('value');
  });

  test('returns null for invalid JSON', async () => {
    const app = new Hono();
    app.post('/test', async (c) => {
      const body = await parseBody(c);
      return c.json({ body });
    });

    const res = await app.request('/test', {
      method: 'POST',
      body: 'not-json',
    });
    const data = await res.json();
    expect(data.body).toBeNull();
  });
});

describe('paginationParams', () => {
  test('returns defaults when no query params', async () => {
    const app = new Hono();
    app.get('/test', (c) => {
      const p = paginationParams(c);
      return c.json(p);
    });

    const res = await app.request('/test');
    const data = await res.json();
    expect(data.limit).toBe(50);
    expect(data.offset).toBe(0);
  });

  test('parses query params', async () => {
    const app = new Hono();
    app.get('/test', (c) => {
      const p = paginationParams(c);
      return c.json(p);
    });

    const res = await app.request('/test?limit=10&offset=20');
    const data = await res.json();
    expect(data.limit).toBe(10);
    expect(data.offset).toBe(20);
  });

  test('clamps limit above max', async () => {
    const app = new Hono();
    app.get('/test', (c) => {
      const p = paginationParams(c, 50, 100);
      return c.json(p);
    });

    const res = await app.request('/test?limit=999');
    const data = await res.json();
    expect(data.limit).toBe(100);
  });

  test('returns default for invalid limit', async () => {
    const app = new Hono();
    app.get('/test', (c) => {
      const p = paginationParams(c);
      return c.json(p);
    });

    const res = await app.request('/test?limit=abc');
    const data = await res.json();
    expect(data.limit).toBe(50);
  });
});
