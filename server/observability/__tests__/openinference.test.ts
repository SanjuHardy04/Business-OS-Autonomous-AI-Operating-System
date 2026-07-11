import { describe, it, expect, mock, vi } from 'bun:test';

let startSpanMock: any;
let recordSpanExceptionMock: any;

mock.module('../tracing', () => {
  startSpanMock = vi.fn((opts: any) => ({ spanId: 'span-1' }));
  recordSpanExceptionMock = vi.fn();
  return {
    startSpan: startSpanMock,
    endSpan: vi.fn(),
    recordSpanException: recordSpanExceptionMock,
  };
});

describe('P0-D#6/#9 openinference — no raw prompts/system in span attributes', () => {
  it('best case: raw prompt & system are NOT emitted; only lengths are', async () => {
    const { tracedLlmCall } = await import('../openinference');
    const SECRET_PROMPT = 'my secret plan with API key sk-12345-SECRET';
    const SECRET_SYSTEM = 'super confidential system instructions';

    await tracedLlmCall(
      { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: SECRET_PROMPT, system: SECRET_SYSTEM },
      async () => ({ content: 'answer', model: 'm', usage: { input: 1, output: 2 }, truncated: false }),
    );

    const attrs = startSpanMock.mock.calls[0][0].attributes;
    expect(attrs['llm.prompt']).toBeUndefined();
    expect(attrs['llm.system']).toBeUndefined();
    expect(attrs['llm.prompt.length']).toBe(SECRET_PROMPT.length);
    expect(attrs['llm.system.length']).toBe(SECRET_SYSTEM.length);
  });

  it('worst case: on error, secret prompt is still not leaked', async () => {
    const { tracedLlmCall } = await import('../openinference');
    const SECRET_PROMPT = 'another secret prompt sk-999';

    await expect(
      tracedLlmCall(
        { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: SECRET_PROMPT, system: 'sys' },
        async () => {
          throw new Error('provider exploded');
        },
      ),
    ).rejects.toThrow('provider exploded');

    const attrs = startSpanMock.mock.calls[startSpanMock.mock.calls.length - 1][0].attributes;
    expect(attrs['llm.prompt']).toBeUndefined();
    expect(attrs['llm.system']).toBeUndefined();
    expect(recordSpanExceptionMock).toHaveBeenCalled();
  });

  it('edge case: undefined system does not crash and is length 0', async () => {
    const { tracedLlmCall } = await import('../openinference');
    await tracedLlmCall(
      { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: 'only prompt' },
      async () => ({ content: 'x', model: 'm', usage: { input: 1, output: 1 }, truncated: false }),
    );
    const attrs = startSpanMock.mock.calls[startSpanMock.mock.calls.length - 1][0].attributes;
    expect(attrs['llm.system']).toBeUndefined();
    expect(attrs['llm.system.length']).toBe(0);
  });
});
