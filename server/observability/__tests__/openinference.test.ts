import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as tracing from '../tracing';

const TEST_DIR = join(tmpdir(), 'aethos-obs-openinference');

function uniqueTraceId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2)}`;
}

describe('P0-D#6/#9 openinference — no raw prompts/system in span attributes', () => {
  beforeEach(() => {
    if (!fs.existsSync(TEST_DIR)) fs.mkdirSync(TEST_DIR, { recursive: true });
    tracing.resetTracing();
    tracing.updateTraceConfig({ enabled: true, jsonlDir: TEST_DIR, maxSpansInMemory: 5000 });
  });

  afterEach(() => {
    try {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    } catch {
      // best-effort cleanup
    }
  });

  it('best case: raw prompt & system are NOT emitted; only lengths are', async () => {
    const { tracedLlmCall } = await import('../openinference');
    const SECRET_PROMPT = 'my secret plan with API key sk-12345-SECRET';
    const SECRET_SYSTEM = 'super confidential system instructions';
    const traceId = uniqueTraceId('oi-best');

    await tracedLlmCall(
      { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: SECRET_PROMPT, system: SECRET_SYSTEM, traceId },
      async () => ({ content: 'answer', model: 'm', usage: { input: 1, output: 2 }, truncated: false }),
    );

    const { spans } = tracing.getTrace(traceId);
    const attrs = spans[0].attributes;
    expect(attrs['llm.prompt']).toBeUndefined();
    expect(attrs['llm.system']).toBeUndefined();
    expect(attrs['llm.prompt.length']).toBe(SECRET_PROMPT.length);
    expect(attrs['llm.system.length']).toBe(SECRET_SYSTEM.length);
  });

  it('worst case: on error, secret prompt is still not leaked', async () => {
    const { tracedLlmCall } = await import('../openinference');
    const SECRET_PROMPT = 'another secret prompt sk-999';
    const traceId = uniqueTraceId('oi-worst');

    await expect(
      tracedLlmCall(
        { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: SECRET_PROMPT, system: 'sys', traceId },
        async () => {
          throw new Error('provider exploded');
        },
      ),
    ).rejects.toThrow('provider exploded');

    const { spans } = tracing.getTrace(traceId);
    const attrs = spans[0].attributes;
    expect(attrs['llm.prompt']).toBeUndefined();
    expect(attrs['llm.system']).toBeUndefined();
    // exception path recorded: span is in ERROR state with the provider message
    expect(spans[0].status).toBe('ERROR');
    expect(spans[0].errorMessage).toBe('provider exploded');
  });

  it('edge case: undefined system does not crash and is length 0', async () => {
    const { tracedLlmCall } = await import('../openinference');
    const traceId = uniqueTraceId('oi-edge');

    await tracedLlmCall(
      { providerName: 'anthropic', model: 'm', agentId: 'a1', taskType: 't', prompt: 'only prompt', traceId },
      async () => ({ content: 'x', model: 'm', usage: { input: 1, output: 1 }, truncated: false }),
    );

    const { spans } = tracing.getTrace(traceId);
    const attrs = spans[0].attributes;
    expect(attrs['llm.system']).toBeUndefined();
    expect(attrs['llm.system.length']).toBe(0);
  });
});
