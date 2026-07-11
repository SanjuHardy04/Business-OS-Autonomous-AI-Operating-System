import { describe, it, expect, beforeAll, afterAll, vi } from 'bun:test';

const TEST_API_KEY = 'sk-super-secret-anthropic-key-999';

let originalFetch: any;

function mockFetch(handler: (url: string, init: any) => Response | Promise<Response>) {
  (globalThis as any).fetch = vi.fn(async (url: any, init: any) => handler(String(url), init));
}

describe('P0-D#2 anthropic provider — request timeout + header safety', () => {
  beforeAll(() => {
    originalFetch = (globalThis as any).fetch;
  });
  afterAll(() => {
    (globalThis as any).fetch = originalFetch;
  });

  it('best case: key in x-api-key header, parses response', async () => {
    let capturedHeaders: Record<string, string> = {};
    mockFetch((_url, init) => {
      capturedHeaders = init.headers;
      return new Response(
        JSON.stringify({ content: [{ text: 'hi' }], usage: { input_tokens: 5, output_tokens: 6 }, model: 'claude-x' }),
        { status: 200 },
      );
    });
    const { createAnthropicProvider } = await import('../anthropic');
    const r = await createAnthropicProvider(TEST_API_KEY).generate('p', 'sys');
    expect(capturedHeaders['x-api-key']).toBe(TEST_API_KEY);
    expect(r.content).toBe('hi');
    expect(r.usage.input).toBe(5);
  });

  it('worst case: 401 returns a clear error', async () => {
    mockFetch(() => new Response('no', { status: 401 }));
    const { createAnthropicProvider } = await import('../anthropic');
    await expect(createAnthropicProvider(TEST_API_KEY).generate('p')).rejects.toThrow(/Anthropic API error \(401\)/);
  });

  it('edge case: hanging call aborts with a timeout error (no leaked connections)', async () => {
    mockFetch(() => Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    const { createAnthropicProvider } = await import('../anthropic');
    await expect(createAnthropicProvider(TEST_API_KEY).generate('p')).rejects.toThrow(/timed out after/);
  });
});
