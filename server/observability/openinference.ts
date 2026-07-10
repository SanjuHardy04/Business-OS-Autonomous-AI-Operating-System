import { startSpan, endSpan, recordSpanException } from './tracing';
import type { SpanAttributes } from './types';
import type { AIResponse, AIProvider } from '../ai/provider';

export function tracedLlmCall(
  params: {
    providerName: string;
    model: string;
    agentId: string;
    taskType: string;
    prompt: string;
    system?: string;
    traceId?: string;
    parentSpanId?: string;
  },
  generateFn: () => Promise<AIResponse>,
): Promise<{ response: AIResponse; spanId: string }> {
  const spanName = `llm.${params.providerName}.${params.model}`;

  const attributes: SpanAttributes = {
    'openinference.span.type': 'LLM',
    'llm.model': params.model,
    'llm.provider': params.providerName,
    'llm.agent_id': params.agentId,
    'llm.task_type': params.taskType,
    'llm.prompt.length': params.prompt.length,
    'llm.prompt': params.prompt.slice(0, 2000),
    'llm.system': (params.system || '').slice(0, 1000),
  };

  const span = startSpan({
    name: spanName,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'CLIENT',
    attributes,
    serviceName: 'aethos-api',
    scope: 'llm',
  });

  const startMs = Date.now();

  return (async () => {
    try {
      const response = await generateFn();
      const latencyMs = Date.now() - startMs;

      const endAttrs: SpanAttributes = {
        'llm.input_tokens': response.usage.input,
        'llm.output_tokens': response.usage.output,
        'llm.total_tokens': String(response.usage.input + response.usage.output),
        'llm.latency_ms': String(latencyMs),
        'llm.response.truncated': response.truncated ? 'true' : 'false',
        'llm.response.model': response.model,
        'llm.response.length': String(response.content.length),
      };

      if (response.cacheCreatedInput) {
        endAttrs['llm.cache_created_input'] = String(response.cacheCreatedInput);
      }
      if (response.cacheReadInput) {
        endAttrs['llm.cache_read_input'] = String(response.cacheReadInput);
      }

      endSpan(span.spanId, { status: 'OK', attributes: endAttrs });
      return { response, spanId: span.spanId };
    } catch (error: any) {
      const latencyMs = Date.now() - startMs;
      recordSpanException(span.spanId, error, { 'llm.latency_ms': String(latencyMs) });
      endSpan(span.spanId, { status: 'ERROR', errorMessage: error.message });
      throw error;
    }
  })();
}

export function tracedEmbedding(
  params: {
    providerName: string;
    model: string;
    inputText: string;
    inputTokens: number;
    agentId?: string;
    traceId?: string;
    parentSpanId?: string;
  },
  embedFn: () => Promise<number[]>,
): Promise<{ result: number[]; spanId: string }> {
  const spanName = `embedding.${params.providerName}.${params.model}`;

  const attributes: SpanAttributes = {
    'openinference.span.type': 'embedding',
    'embedding.model': params.model,
    'embedding.provider': params.providerName,
    'embedding.input_length': String(params.inputText.length),
    'embedding.input_tokens': String(params.inputTokens),
    'embedding.dimensions': '0',
  };

  const span = startSpan({
    name: spanName,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'CLIENT',
    attributes,
    serviceName: 'aethos-api',
    scope: 'embedding',
  });

  const startMs = Date.now();

  return (async () => {
    try {
      const result = await embedFn();
      const latencyMs = Date.now() - startMs;

      endSpan(span.spanId, {
        status: 'OK',
        attributes: {
          'embedding.dimensions': String(result.length),
          'embedding.latency_ms': String(latencyMs),
        },
      });
      return { result, spanId: span.spanId };
    } catch (error: any) {
      recordSpanException(span.spanId, error, { 'embedding.latency_ms': String(Date.now() - startMs) });
      endSpan(span.spanId, { status: 'ERROR', errorMessage: error.message });
      throw error;
    }
  })();
}

export function wrapProviderWithOpenInference(
  provider: AIProvider,
  defaultTraceId?: string,
  defaultParentSpanId?: string,
): AIProvider {
  return {
    name: provider.name,
    async generate(prompt: string, system?: string, model?: string, options?: { taskType?: string; maxTokens?: number; agentId?: string }): Promise<AIResponse> {
      const result = await tracedLlmCall(
        {
          providerName: provider.name,
          model: model || 'default',
          agentId: options?.agentId || 'unknown',
          taskType: options?.taskType || 'unknown',
          prompt,
          system,
          traceId: defaultTraceId,
          parentSpanId: defaultParentSpanId,
        },
        () => provider.generate(prompt, system, model, options as any),
      );
      return result.response;
    },
  };
}