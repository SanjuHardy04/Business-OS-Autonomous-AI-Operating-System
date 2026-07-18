import { describe, it, expect } from 'bun:test';
import app from '../token-compression';
import { tokenCompressor } from '../../agents/advanced/token-compression';

function makeReq(method: string, path: string, body?: unknown) {
  return new Request(`http://localhost${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe('token-compression routes', () => {
  it('BEST: POST /compress returns a CompressionResult', async () => {
    tokenCompressor.reset();
    const res = await app.fetch(makeReq('POST', '/compress', { text: 'hello    world .' }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.compressed).toBe('hello world.');
    expect(data.originalTokens).toBeGreaterThan(0);
  });

  it('WORST: POST /compress without text → 400', async () => {
    const res = await app.fetch(makeReq('POST', '/compress', {}));
    expect(res.status).toBe(400);
  });

  it('BEST: GET /stats and GET /health respond', async () => {
    const stats = await app.fetch(makeReq('GET', '/stats'));
    expect(stats.status).toBe(200);
    const health = await app.fetch(makeReq('GET', '/health'));
    expect(health.status).toBe(200);
  });

  it('BEST: GET /export then POST /import round-trips', async () => {
    const exp = await app.fetch(makeReq('GET', '/export'));
    const { state } = await exp.json();
    const imp = await app.fetch(makeReq('POST', '/import', { state }));
    expect(imp.status).toBe(200);
  });

  it('WORST: POST /import with invalid state → 400', async () => {
    const res = await app.fetch(makeReq('POST', '/import', { state: 'nope' }));
    expect(res.status).toBe(400);
  });
});
