import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { generateRequestSignature, verifyRequestSignature } from '../fortress';
import { env } from '../../env';

function mockCtx(body: string, headers: Record<string, string>) {
  return {
    req: {
      header: (h: string) => headers[h] ?? null,
      text: async () => body,
    },
  } as any;
}

function freshTimestamp() {
  return String(Math.floor(Date.now() / 1000));
}

describe('P0-D#7 fortress — request signature signs the REAL body', () => {
  beforeEach(() => {
    env.REQUIRE_REQUEST_SIGNING = 'true';
    env.FOUNDER_MASTER_KEY = 'a'.repeat(32);
  });

  afterEach(() => {
    env.REQUIRE_REQUEST_SIGNING = 'false';
    env.FOUNDER_MASTER_KEY = undefined;
  });

  it('best case: valid signature + matching body verifies true', async () => {
    const body = JSON.stringify({ action: 'deploy', env: 'prod' });
    const ts = freshTimestamp();
    const sig = generateRequestSignature(ts, body, env.FOUNDER_MASTER_KEY!);
    const ctx = mockCtx(body, { 'X-Request-Timestamp': ts, 'X-Request-Signature': sig });
    expect(await verifyRequestSignature(ctx)).toBe(true);
  });

  it('best case: empty body is signed and verified', async () => {
    const body = '';
    const ts = freshTimestamp();
    const sig = generateRequestSignature(ts, body, env.FOUNDER_MASTER_KEY!);
    const ctx = mockCtx(body, { 'X-Request-Timestamp': ts, 'X-Request-Signature': sig });
    expect(await verifyRequestSignature(ctx)).toBe(true);
  });

  it('worst case: tampered body fails verification', async () => {
    const body = JSON.stringify({ amount: 100 });
    const ts = freshTimestamp();
    const sig = generateRequestSignature(ts, body, env.FOUNDER_MASTER_KEY!);
    const ctx = mockCtx(JSON.stringify({ amount: 999999 }), { 'X-Request-Timestamp': ts, 'X-Request-Signature': sig });
    expect(await verifyRequestSignature(ctx)).toBe(false);
  });

  it('worst case: missing signature headers fails', async () => {
    expect(await verifyRequestSignature(mockCtx('{}', {}))).toBe(false);
  });

  it('worst case: stale timestamp (>300s) fails', async () => {
    const body = 'data';
    const ts = String(Math.floor(Date.now() / 1000) - 400);
    const sig = generateRequestSignature(ts, body, env.FOUNDER_MASTER_KEY!);
    const ctx = mockCtx(body, { 'X-Request-Timestamp': ts, 'X-Request-Signature': sig });
    expect(await verifyRequestSignature(ctx)).toBe(false);
  });

  it('edge case: malformed base64 signature fails gracefully (no throw)', async () => {
    const ctx = mockCtx('{}', { 'X-Request-Timestamp': freshTimestamp(), 'X-Request-Signature': 'not-valid-base64!!!' });
    expect(await verifyRequestSignature(ctx)).toBe(false);
  });

  it('edge case: REQUIRE_REQUEST_SIGNING=false bypasses verification', async () => {
    env.REQUIRE_REQUEST_SIGNING = 'false';
    expect(await verifyRequestSignature(mockCtx('{}', {}))).toBe(true);
  });

  it('regression: old literal "TODO" body signature would NOT verify against a real body', async () => {
    // The previous code signed the literal string 'TODO'. Prove that cannot pass for a real body.
    const body = JSON.stringify({ cmd: 'rm -rf /' });
    const ts = freshTimestamp();
    const oldStyleSig = generateRequestSignature(ts, 'TODO', env.FOUNDER_MASTER_KEY!);
    const ctx = mockCtx(body, { 'X-Request-Timestamp': ts, 'X-Request-Signature': oldStyleSig });
    expect(await verifyRequestSignature(ctx)).toBe(false);
  });
});
