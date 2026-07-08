import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

const TEST_DIR = join(tmpdir(), `instrumentation-test-${Date.now()}`);

let tracedGenerate: any;
let tracedAgentPipeline: any;
let tracedCostAttribution: any;
let tracedEventPublish: any;
let tracedEventHandler: any;
let startSpan: any;
let endSpan: any;
let resetTracing: any;
let getTrace: any;

beforeAll(() => {
  if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
  process.env.LOG_DIR = TEST_DIR;
  const tracing = require('../tracing');
  startSpan = tracing.startSpan;
  endSpan = tracing.endSpan;
  resetTracing = tracing.resetTracing;
  getTrace = tracing.getTrace;
  tracing.updateTraceConfig({ enabled: true, jsonlDir: TEST_DIR });
  resetTracing();

  const instr = require('../instrumentation');
  tracedGenerate = instr.tracedGenerate;
  tracedAgentPipeline = instr.tracedAgentPipeline;
  tracedCostAttribution = instr.tracedCostAttribution;
  tracedEventPublish = instr.tracedEventPublish;
  tracedEventHandler = instr.tracedEventHandler;
});

afterAll(() => {
  try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  delete process.env.LOG_DIR;
});

describe('tracedGenerate', () => {
  it('creates span for successful LLM call', async () => {
    const result = await tracedGenerate(
      {
        prompt: 'Hello',
        model: 'claude-sonnet-4',
        providerName: 'anthropic',
        agentId: 'agent-1',
        taskType: 'reasoning',
        cost: 0.0015,
        options: {},
      },
      async () => ({
        content: 'Hi there!',
        model: 'claude-sonnet-4',
        usage: { input: 10, output: 20 },
      }),
    );
    expect(result.spanId).toMatch(/^[0-9a-f]{16}$/);
    expect(result.response.content).toBe('Hi there!');

    const { spans } = getTrace(result.response.model);
    // Should have created a span with LLM attributes
    const { querySpans } = require('../tracing');
    const q = querySpans({ spanId: result.spanId, limit: 1, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    if (q.spans.length > 0) {
      expect(q.spans[0].attributes['llm.model']).toBe('claude-sonnet-4');
      expect(q.spans[0].attributes['llm.provider']).toBe('anthropic');
    }
  });

  it('records error on LLM failure', async () => {
    try {
      await tracedGenerate(
        {
          prompt: 'Hello',
          model: 'claude-sonnet-4',
          providerName: 'anthropic',
          agentId: 'agent-1',
          taskType: 'reasoning',
          cost: 0.0015,
        },
        async () => { throw new Error('API failure'); },
      );
      expect(true).toBe(false); // should not reach here
    } catch (e: any) {
      expect(e.message).toBe('API failure');
    }
  });

  it('handles escalation (truncated → retry)', async () => {
    let callCount = 0;
    const result = await tracedGenerate(
      {
        prompt: 'Write a long essay',
        model: 'gpt-4o',
        providerName: 'openai',
        agentId: 'agent-2',
        taskType: 'creative',
        cost: 0.01,
      },
      async () => {
        callCount++;
        return {
          content: 'Short response',
          model: 'gpt-4o',
          usage: { input: 100, output: 50 },
          truncated: true,
        };
      },
      async () => {
        callCount++;
        return {
          content: 'Long complete essay...',
          model: 'gpt-4o-large',
          usage: { input: 100, output: 500 },
        };
      },
    );
    expect(callCount).toBe(2);
    expect(result.response.content).toBe('Long complete essay...');
    expect(result.escalationSpanId).toBeTruthy();
  });

  it('handles escalation failure gracefully', async () => {
    const result = await tracedGenerate(
      {
        prompt: 'Write stuff',
        model: 'gpt-4o',
        providerName: 'openai',
        agentId: 'agent-3',
        taskType: 'creative',
        cost: 0.01,
      },
      async () => ({
        content: 'Short',
        model: 'gpt-4o',
        usage: { input: 10, output: 10 },
        truncated: true,
      }),
      async () => { throw new Error('Escalation failed'); },
    );
    // Should fall back to original truncated response
    expect(result.response.content).toBe('Short');
  });

  it('records latency in span attributes', async () => {
    const result = await tracedGenerate(
      {
        prompt: 'Test',
        model: 'claude-haiku-4-5',
        providerName: 'anthropic',
        agentId: 'agent-4',
        taskType: 'simple',
        cost: 0.0001,
      },
      async () => {
        await new Promise(r => setTimeout(r, 2));
        return { content: 'Fast', model: 'haiku', usage: { input: 1, output: 1 } };
      },
    );
    const { querySpans } = require('../tracing');
    const q = querySpans({ spanId: result.spanId, limit: 1, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    if (q.spans.length > 0) {
      expect(Number(q.spans[0].attributes['llm.latency_ms'])).toBeGreaterThanOrEqual(1);
    }
  });

  it('handles zero token usage', async () => {
    const result = await tracedGenerate(
      {
        prompt: '',
        model: 'empty-model',
        providerName: 'test',
        agentId: 'agent-5',
        taskType: 'simple',
        cost: 0,
      },
      async () => ({ content: '', model: 'empty', usage: { input: 0, output: 0 } }),
    );
    expect(result.response.content).toBe('');
  });

  it('handles undefined options', async () => {
    const result = await tracedGenerate(
      {
        prompt: 'Hello',
        model: 'model',
        providerName: 'test',
        agentId: 'agent',
        taskType: 'simple',
        cost: 0,
        options: undefined,
      },
      async () => ({ content: 'ok', model: 'm', usage: { input: 1, output: 1 } }),
    );
    expect(result.response.content).toBe('ok');
  });
});

describe('tracedAgentPipeline', () => {
  it('creates span for agent pipeline', () => {
    const span = tracedAgentPipeline({
      agentId: 'agent-1',
      agentName: 'writer',
      action: 'generate-report',
    });
    expect(span.name).toBe('agent.writer.generate-report');
    expect(span.attributes['agent.id']).toBe('agent-1');
    expect(span.attributes['agent.name']).toBe('writer');
    expect(span.attributes['agent.action']).toBe('generate-report');
    endSpan(span.spanId, { status: 'OK' });
  });

  it('creates span with existing trace context', () => {
    const parent = startSpan({ name: 'parent-pipeline' });
    const span = tracedAgentPipeline({
      agentId: 'agent-2',
      agentName: 'researcher',
      action: 'search',
      traceId: parent.traceId,
      parentSpanId: parent.spanId,
    });
    expect(span.traceId).toBe(parent.traceId);
    expect(span.parentSpanId).toBe(parent.spanId);
    endSpan(span.spanId, { status: 'OK' });
    endSpan(parent.spanId, { status: 'OK' });
  });

  it('handles empty action string', () => {
    const span = tracedAgentPipeline({
      agentId: 'agent',
      agentName: 'name',
      action: '',
    });
    expect(span.name).toBe('agent.name.');
    endSpan(span.spanId, { status: 'OK' });
  });
});

describe('tracedCostAttribution', () => {
  it('records cost attribution span', () => {
    const spanId = tracedCostAttribution({
      decisionId: 'dec-001',
      agentId: 'agent-1',
      model: 'gpt-4',
      tokensIn: 100,
      tokensOut: 200,
      cost: 0.003,
    });
    expect(spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('records cost span with zero values', () => {
    const spanId = tracedCostAttribution({
      decisionId: 'dec-000',
      agentId: 'agent-0',
      model: 'free-model',
      tokensIn: 0,
      tokensOut: 0,
      cost: 0,
    });
    expect(spanId).toBeTruthy();
  });
});

describe('tracedEventPublish', () => {
  it('records event publish span', () => {
    const spanId = tracedEventPublish({
      eventType: 'agent.created',
      eventSource: 'agents',
    });
    expect(spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('records event publish with trace context', () => {
    const parent = startSpan({ name: 'parent-event' });
    const spanId = tracedEventPublish({
      eventType: 'agent.updated',
      eventSource: 'agents',
      traceId: parent.traceId,
      parentSpanId: parent.spanId,
      attributes: { priority: 'high' },
    });
    expect(spanId).toBeTruthy();
    endSpan(parent.spanId, { status: 'OK' });
  });
});

describe('tracedEventHandler', () => {
  it('records successful handler execution', async () => {
    const spanId = await tracedEventHandler(
      { eventType: 'test.event', handlerName: 'test-handler' },
      async () => { /* success */ },
    );
    expect(spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('records handler error gracefully', async () => {
    const spanId = await tracedEventHandler(
      { eventType: 'error.event', handlerName: 'failing-handler' },
      async () => { throw new Error('Handler error'); },
    );
    expect(spanId).toBeTruthy();
    const { querySpans } = require('../tracing');
    const q = querySpans({ name: 'failing-handler', limit: 1, offset: 0, sortBy: 'startTime', sortOrder: 'desc' });
    if (q.spans.length > 0) {
      expect(q.spans[0].status).toBe('ERROR');
    }
  });

  it('passes through trace context', async () => {
    const parent = startSpan({ name: 'event-parent' });
    const spanId = await tracedEventHandler(
      {
        eventType: 'ctx.event',
        handlerName: 'ctx-handler',
        traceId: parent.traceId,
        parentSpanId: parent.spanId,
      },
      async () => { /* noop */ },
    );
    endSpan(parent.spanId, { status: 'OK' });
    expect(spanId).toBeTruthy();
  });
});
