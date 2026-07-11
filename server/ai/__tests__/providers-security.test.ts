import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, vi } from 'bun:test';

const TEST_API_KEY = 'sk-super-secret-gemini-key-12345';

let originalFetch: any;

function mockFetch(handler: (url: string, init: any) => Response | Promise<Response>) {
  (globalThis as any).fetch = vi.fn(async (url: any, init: any) => handler(String(url), init));
}

describe('P0-D#1 gemini provider — API key must NOT be in URL', () => {
  beforeAll(() => {
    originalFetch = (globalThis as any).fetch;
  });
  afterAll(() => {
    (globalThis as any).fetch = originalFetch;
  });

  it('best case: key sent in x-goog-api-key header, never in query string', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    mockFetch((url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 2 } }),
        { status: 200 },
      );
    });
    const { createGeminiProvider } = await import('../gemini');
    await createGeminiProvider(TEST_API_KEY).generate('hello', 'system-prompt');

    expect(capturedUrl).not.toContain(TEST_API_KEY);
    expect(capturedUrl).not.toContain('key=');
    expect(capturedUrl).not.toContain('?');
    expect(capturedHeaders['x-goog-api-key']).toBe(TEST_API_KEY);
  });

  it('best case: parses a successful response correctly', async () => {
    mockFetch(() =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'answer' }] } }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 } }),
        { status: 200 },
      ),
    );
    const { createGeminiProvider } = await import('../gemini');
    const r = await createGeminiProvider(TEST_API_KEY).generate('p');
    expect(r.content).toBe('answer');
    expect(r.usage.input).toBe(3);
    expect(r.usage.output).toBe(4);
  });

  it('worst case: 401 returns a clear, non-leaking error', async () => {
    mockFetch(() => new Response('unauthorized', { status: 401 }));
    const { createGeminiProvider } = await import('../gemini');
    await expect(createGeminiProvider(TEST_API_KEY).generate('p')).rejects.toThrow(/Gemini API error \(401\)/);
  });

  it('worst case: 429 rate-limit error surfaced distinctly', async () => {
    mockFetch(() => new Response('slow down', { status: 429 }));
    const { createGeminiProvider } = await import('../gemini');
    await expect(createGeminiProvider(TEST_API_KEY).generate('p')).rejects.toThrow(/rate limited \(429\)/);
  });

  it('edge case: truncated response is flagged', async () => {
    mockFetch(() =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }], usageMetadata: {} }),
        { status: 200 },
      ),
    );
    const { createGeminiProvider } = await import('../gemini');
    const r = await createGeminiProvider(TEST_API_KEY).generate('p');
    expect(r.truncated).toBe(true);
  });
});

describe('P0-D#2 gemini provider — request timeout', () => {
  it('edge case: a hanging API call aborts and throws a timeout error (no connection exhaustion)', async () => {
    // Simulate the AbortSignal firing (we never wait the real 60s) by rejecting like an abort.
    mockFetch(() => Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    const { createGeminiProvider } = await import('../gemini');
    await expect(createGeminiProvider(TEST_API_KEY).generate('p')).rejects.toThrow(/timed out after/);
  });
});
