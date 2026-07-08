import { logger } from './logger';

export type ErrorType =
  | 'system_error'
  | 'model_error'
  | 'timeout'
  | 'rate_limited'
  | 'hallucination'
  | 'security_event'
  | 'validation_error'
  | 'policy_block'
  | 'unknown';

export type ErrorSeverity = 'critical' | 'warning' | 'info';

export const ERROR_TAXONOMY: Record<ErrorType, { severity: ErrorSeverity; description: string }> = {
  system_error: { severity: 'critical', description: 'Filesystem full, process crash, unrecoverable state' },
  model_error: { severity: 'warning', description: 'AI provider 5xx, model unavailable, malformed response' },
  timeout: { severity: 'warning', description: 'Operation exceeded time limit (memory read, model call, etc.)' },
  rate_limited: { severity: 'info', description: '429 from API or internal rate limiter engaged' },
  hallucination: { severity: 'warning', description: 'AI output confidence below threshold, likely hallucination' },
  security_event: { severity: 'critical', description: 'Failed login > 100, unauthorized access attempt, brute force' },
  validation_error: { severity: 'info', description: 'Bad input format, schema validation failure' },
  policy_block: { severity: 'warning', description: 'Policy engine blocked an action (e.g., hallucination pre-check)' },
  unknown: { severity: 'info', description: 'Unrecognized error type — raw type preserved in data' },
};

export const EVENT_BUS_TYPES: Set<ErrorType> = new Set(['security_event', 'policy_block', 'hallucination', 'system_error']);

export interface ClassifiedError {
  type: ErrorType;
  severity: ErrorSeverity;
  message: string;
  data: Record<string, unknown>;
  traceId?: string;
  rawType?: string;
}

export function classifyError(error: unknown, module: string, traceId?: string, extra?: Record<string, unknown>): ClassifiedError {
  const message = extractMessage(error);
  const errorType = detectErrorType(error, message);
  const taxonomy = ERROR_TAXONOMY[errorType];

  const classified: ClassifiedError = {
    type: errorType,
    severity: taxonomy.severity,
    message,
    data: {
      ...extra,
      module,
      ...(errorType === 'unknown' ? { rawType: typeof error === 'object' && error !== null ? (error as any).constructor?.name || typeof error : typeof error } : {}),
      ...(error instanceof Error ? { stack: error.stack?.slice(0, 500) } : {}),
    },
    traceId,
    ...(errorType === 'unknown' ? { rawType: typeof error === 'object' && error !== null ? (error as any).constructor?.name || typeof error : typeof error } : {}),
  };

  logger[taxonomy.severity === 'critical' ? 'error' : taxonomy.severity === 'warning' ? 'warn' : 'info'](
    errorType,
    message,
    classified.data,
    traceId,
  );

  return classified;
}

function extractMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const e = error as any;
    return e.message || e.error || e.reason || JSON.stringify(error).slice(0, 200);
  }
  return String(error);
}

function detectErrorType(error: unknown, message: string): ErrorType {
  const lowerMsg = message.toLowerCase();

  if (error && typeof error === 'object') {
    const e = error as any;
    if (e.type && ERROR_TAXONOMY[e.type as ErrorType]) return e.type as ErrorType;
  }

  // Long-context checks first (low false-positive risk)
  if (lowerMsg.includes('hallucination') || lowerMsg.includes('confidence below') || lowerMsg.includes('low confidence')) {
    return 'hallucination';
  }
  if (lowerMsg.includes('unauthorized') || lowerMsg.includes('brute force') || lowerMsg.includes('failed login')) {
    return 'security_event';
  }
  if (lowerMsg.includes('too many requests')) {
    return 'rate_limited';
  }
  if (lowerMsg.includes('invalid input')) {
    return 'validation_error';
  }
  if (lowerMsg.includes('model error') || lowerMsg.includes('provider error') || lowerMsg.includes('5xx') || lowerMsg.includes('api error')) {
    return 'model_error';
  }
  if (lowerMsg.includes('disk full') || lowerMsg.includes('enoent') || lowerMsg.includes('eaccess') || lowerMsg.includes('eexist')) {
    return 'system_error';
  }

  // Medium-context checks (require message >= 15 chars to avoid false positives on short text)
  if (lowerMsg.length >= 15) {
    if (lowerMsg.includes('security')) return 'security_event';
    if (lowerMsg.includes('timed out') || lowerMsg.includes('timedout')) return 'timeout';
    if (lowerMsg.includes('rate limit')) return 'rate_limited';
    if (lowerMsg.includes('validation') || lowerMsg.includes('schema')) return 'validation_error';
    if (lowerMsg.includes('policy') && (lowerMsg.includes('block') || lowerMsg.includes('denied'))) return 'policy_block';
  }

  // Short-pattern checks (require message >= 25 chars to avoid everyday word matches)
  if (lowerMsg.length >= 25) {
    if (lowerMsg.includes('timeout')) return 'timeout';
  }

  return 'unknown';
}

export function shouldPublishToEventBus(type: ErrorType): boolean {
  return EVENT_BUS_TYPES.has(type);
}
