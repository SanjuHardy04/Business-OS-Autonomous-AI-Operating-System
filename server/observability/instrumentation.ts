import { startSpan, endSpan, addSpanEvent, recordSpanException, getActiveSpan } from './tracing';
import type { SpanAttributes, Span } from './types';
import type { AIResponse, GenerateOptions } from '../ai/provider';

export interface InstrumentedGenerateResult {
  response: AIResponse;
  spanId: string;
  escalationSpanId?: string;
}

/**
 * Wraps an AI provider generate call with OpenInference-style tracing.
 * Creates a span for the call, captures model/provider/tokens/cost/latency.
 * If the response is truncated and an escalation function is provided,
 * creates a child span for the escalation call.
 */
export async function tracedGenerate(
  params: {
    prompt: string;
    system?: string;
    model: string;
    providerName: string;
    agentId: string;
    taskType: string;
    traceId?: string;
    parentSpanId?: string;
    options?: GenerateOptions;
    cost: number;
  },
  generateFn: () => Promise<AIResponse>,
  escalateFn?: () => Promise<AIResponse>,
): Promise<InstrumentedGenerateResult> {
  const attributes: SpanAttributes = {
    'openinference.span.type': 'LLM',
    'llm.model': params.model,
    'llm.provider': params.providerName,
    'llm.task_type': params.taskType,
    'llm.agent_id': params.agentId,
    'llm.prompt.length': params.prompt.length,
    'llm.system.length': params.system?.length || 0,
  };

  if (typeof params.cost === 'number') {
    attributes['llm.cost'] = params.cost;
  }

  const span = startSpan({
    name: `llm.${params.providerName}.${params.model}`,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'CLIENT',
    attributes,
    serviceName: 'aethos-api',
    scope: 'llm',
  });

  const startMs = Date.now();

  try {
    const response = await generateFn();
    const latencyMs = Date.now() - startMs;

    const endAttrs: SpanAttributes = {
      'llm.input_tokens': response.usage.input,
      'llm.output_tokens': response.usage.output,
      'llm.total_tokens': response.usage.input + response.usage.output,
      'llm.latency_ms': latencyMs,
      'llm.response.truncated': response.truncated ? 'true' : 'false',
    };

    if (response.cacheCreatedInput) {
      endAttrs['llm.cache_created_input'] = response.cacheCreatedInput;
    }
    if (response.cacheReadInput) {
      endAttrs['llm.cache_read_input'] = response.cacheReadInput;
    }

    addSpanEvent(span.spanId, 'llm.response', {
      'response.length': response.content.length,
      'response.model': response.model,
      'response.truncated': String(response.truncated || false),
    });

    if (response.truncated && escalateFn) {
      endSpan(span.spanId, {
        status: 'OK',
        attributes: { ...endAttrs, 'llm.escalated': 'true' },
      });

      const escalationSpan = startSpan({
        name: `llm.escalation.${params.model}`,
        traceId: span.traceId,
        parentSpanId: span.spanId,
        kind: 'CLIENT',
        attributes: {
          'openinference.span.type': 'LLM',
          'llm.model': params.model,
          'llm.provider': params.providerName,
          'llm.task_type': params.taskType,
          'llm.agent_id': params.agentId,
          'llm.escalation': 'true',
        },
        serviceName: 'aethos-api',
        scope: 'llm.escalation',
      });

      const escalateStartMs = Date.now();

      try {
        const escalatedResponse = await escalateFn();
        const escalateLatency = Date.now() - escalateStartMs;

        endSpan(escalationSpan.spanId, {
          status: 'OK',
          attributes: {
            'llm.input_tokens': escalatedResponse.usage.input,
            'llm.output_tokens': escalatedResponse.usage.output,
            'llm.total_tokens': escalatedResponse.usage.input + escalatedResponse.usage.output,
            'llm.latency_ms': escalateLatency,
            'llm.escalation.model': escalatedResponse.model,
          },
        });

        return { response: escalatedResponse, spanId: escalationSpan.spanId, escalationSpanId: escalationSpan.spanId };
      } catch (escalateError: any) {
        recordSpanException(escalationSpan.spanId, escalateError, {
          'llm.escalation.failed': 'true',
        });
        endSpan(escalationSpan.spanId, { status: 'ERROR', errorMessage: escalateError.message });
        // Fall through to return original truncated response
      }
    }

    endSpan(span.spanId, { status: 'OK', attributes: endAttrs });
    return { response, spanId: span.spanId };

  } catch (error: any) {
    const latencyMs = Date.now() - startMs;
    recordSpanException(span.spanId, error, {
      'llm.latency_ms': latencyMs,
      'llm.error.type': error.name || 'Error',
    });
    endSpan(span.spanId, {
      status: 'ERROR',
      errorMessage: error.message,
      attributes: { 'llm.latency_ms': latencyMs },
    });
    throw error;
  }
}

/**
 * Creates a root span for an agent execution pipeline.
 */
export function tracedAgentPipeline(
  params: {
    agentId: string;
    agentName: string;
    action: string;
    traceId?: string;
    parentSpanId?: string;
  },
): Span {
  return startSpan({
    name: `agent.${params.agentName}.${params.action}`,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'INTERNAL',
    attributes: {
      'agent.id': params.agentId,
      'agent.name': params.agentName,
      'agent.action': params.action,
    },
    serviceName: 'aethos-api',
    scope: 'agent',
  });
}

/**
 * Creates a span around a cost attribution call.
 */
export function tracedCostAttribution(
  params: {
    decisionId: string;
    agentId: string;
    model: string;
    tokensIn: number;
    tokensOut: number;
    cost: number;
    traceId?: string;
    parentSpanId?: string;
  },
): string {
  const span = startSpan({
    name: `cost.${params.model}`,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'INTERNAL',
    attributes: {
      'cost.decision_id': params.decisionId,
      'cost.agent_id': params.agentId,
      'cost.model': params.model,
      'cost.tokens_in': params.tokensIn,
      'cost.tokens_out': params.tokensOut,
      'cost.amount': params.cost,
    },
    serviceName: 'aethos-api',
    scope: 'cost',
  });

  endSpan(span.spanId, { status: 'OK' });
  return span.spanId;
}

/**
 * Creates a span around an event bus publish.
 */
export function tracedEventPublish(
  params: {
    eventType: string;
    eventSource: string;
    traceId?: string;
    parentSpanId?: string;
    attributes?: SpanAttributes;
  },
): string {
  const span = startSpan({
    name: `event.publish.${params.eventType}`,
    traceId: params.traceId,
    parentSpanId: params.parentSpanId,
    kind: 'PRODUCER',
    attributes: {
      'event.type': params.eventType,
      'event.source': params.eventSource,
      ...(params.attributes || {}),
    },
    serviceName: 'aethos-api',
    scope: 'event',
  });

  endSpan(span.spanId, { status: 'OK' });
  return span.spanId;
}

/**
 * Wraps an event handler execution with a span.
 */
export function tracedEventHandler(
  params: {
    eventType: string;
    handlerName: string;
    traceId?: string;
    parentSpanId?: string;
  },
  handlerFn: () => Promise<void>,
): Promise<string> {
  return (async () => {
    const span = startSpan({
      name: `event.handle.${params.handlerName}`,
      traceId: params.traceId,
      parentSpanId: params.parentSpanId,
      kind: 'CONSUMER',
      attributes: {
        'event.type': params.eventType,
        'event.handler': params.handlerName,
      },
      serviceName: 'aethos-api',
      scope: 'event',
    });

    try {
      await handlerFn();
      endSpan(span.spanId, { status: 'OK' });
    } catch (error: any) {
      recordSpanException(span.spanId, error);
      endSpan(span.spanId, { status: 'ERROR', errorMessage: error.message });
    }

    return span.spanId;
  })();
}
