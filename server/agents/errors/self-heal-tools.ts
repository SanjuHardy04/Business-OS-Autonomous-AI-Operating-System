import type { ToolCall, ToolResult } from '../types';

export enum ToolErrorCategory {
  Transient = 'transient',
  BadArgs = 'bad_args',
  Auth = 'auth',
  RateLimit = 'rate_limit',
  NotFound = 'not_found',
  Internal = 'internal',
  Unknown = 'unknown',
}

export interface SelfHealOptions {
  maxRetries?: number;
  baseDelayMs?: number;
}

export interface SelfHealResult {
  succeeded: boolean;
  result?: unknown;
  error?: string;
  attempts: number;
  fixes?: string[];
}

const DEFAULT_OPTIONS: Required<SelfHealOptions> = {
  maxRetries: 3,
  baseDelayMs: 500,
};

const TRANSIENT_PATTERNS = [
  'timed out', 'timeout', 'econnreset', 'etimedout', 'eagain', 'econnrefused', 'enotfound',
  'eai_again', 'econnaborted', 'enetunreach', 'ehostunreach', 'ehostdown',
];

const BAD_ARGS_PATTERNS = [
  'required', 'missing', 'invalid', 'must be',
  'unknown field', 'unexpected field', 'is required',
  'expected string', 'expected number', 'expected boolean', 'expected array', 'expected object',
];

const AUTH_PATTERNS = [
  'unauthorized', 'forbidden', 'apikey', 'api key', 'invalid key',
  'authentication', 'permission denied', 'access denied', 'http 403', 'http 401',
];

const RATE_LIMIT_PATTERNS = [
  'rate limit', 'too many requests', 'http 429', 'quota exceeded',
  'rate_limit', 'ratelimit',
];

const NOT_FOUND_PATTERNS = [
  'not found', 'http 404', 'no such', 'does not exist',
];

const INTERNAL_PATTERNS = [
  'internal server error', 'http 500', 'http 503', 'unexpected error',
];

function msgContainsAny(msg: string, patterns: string[]): boolean {
  const lower = msg.toLowerCase();
  return patterns.some(p => lower.includes(p));
}

export function classifyToolError(error: string): ToolErrorCategory {
  if (!error) return ToolErrorCategory.Unknown;
  const msg = error.toLowerCase();

  if (msgContainsAny(msg, TRANSIENT_PATTERNS)) return ToolErrorCategory.Transient;
  if (msgContainsAny(msg, RATE_LIMIT_PATTERNS)) return ToolErrorCategory.RateLimit;
  if (msgContainsAny(msg, AUTH_PATTERNS)) return ToolErrorCategory.Auth;
  if (msgContainsAny(msg, BAD_ARGS_PATTERNS)) return ToolErrorCategory.BadArgs;
  if (msgContainsAny(msg, NOT_FOUND_PATTERNS)) return ToolErrorCategory.NotFound;
  if (msgContainsAny(msg, INTERNAL_PATTERNS)) return ToolErrorCategory.Internal;

  return ToolErrorCategory.Unknown;
}

export function fixToolArgs(
  args: Record<string, unknown>,
  error: string,
  schema?: Record<string, unknown>,
): Record<string, unknown> | null {
  const fixed: Record<string, unknown> = { ...args };
  let modified = false;
  const msg = error.toLowerCase();
  const category = classifyToolError(error);

  if (category === ToolErrorCategory.BadArgs) {
    const hasUnknownField = msg.includes('unknown field') || msg.includes('unexpected field');
    const hasMissingRequired = msg.includes('required') || msg.includes('missing');
    const hasWrongType = msg.includes('expected') || msg.includes('invalid');

    if (hasMissingRequired) {
      const fieldMatch = msg.match(/"([^"]+)"|'([^']+)'|field[:\s]+(\w+)/);
      const fieldName = fieldMatch?.[1] || fieldMatch?.[2] || fieldMatch?.[3];

      if (fieldName && !fixed[fieldName]) {
        const candidateKey = findSimilarKey(fixed, fieldName);
        if (candidateKey) {
          fixed[fieldName] = fixed[candidateKey];
          delete fixed[candidateKey];
          modified = true;
        }
      }

      for (const key of Object.keys(fixed)) {
        if (fixed[key] === '' || fixed[key] === null || fixed[key] === undefined) {
          delete fixed[key];
          modified = true;
        }
      }
    }

    if (hasWrongType) {
      for (const key of Object.keys(fixed)) {
        const val = fixed[key];
        if (typeof val === 'string' && msg.includes('number')) {
          const num = Number(val);
          if (!isNaN(num)) {
            fixed[key] = num;
            modified = true;
          }
        } else if (typeof val === 'number' && msg.includes('string')) {
          fixed[key] = String(val);
          modified = true;
        } else if (typeof val === 'string' && msg.includes('boolean')) {
          if (val.toLowerCase() === 'true') { fixed[key] = true; modified = true; }
          else if (val.toLowerCase() === 'false') { fixed[key] = false; modified = true; }
        }
      }
    }

    if (hasUnknownField && schema) {
      const knownKeys = getSchemaKeys(schema);
      if (knownKeys.length > 0) {
        for (const key of Object.keys(fixed)) {
          if (!knownKeys.includes(key)) {
            delete fixed[key];
            modified = true;
          }
        }
      }
    }
  }

  return modified ? fixed : null;
}

function findSimilarKey(
  obj: Record<string, unknown>,
  target: string,
): string | undefined {
  const targetLower = target.toLowerCase();
  for (const key of Object.keys(obj)) {
    const keyLower = key.toLowerCase();
    if (keyLower === targetLower) return key;
    if (keyLower.includes(targetLower) || targetLower.includes(keyLower)) return key;
    const keyNoPrefix = keyLower.replace(/^[a-z]+_/, '');
    if (keyNoPrefix === targetLower) return key;
  }
  return undefined;
}

function getSchemaKeys(schema: Record<string, unknown>): string[] {
  if (schema.properties && typeof schema.properties === 'object') {
    return Object.keys(schema.properties as Record<string, unknown>);
  }
  return [];
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function selfHealToolCall(
  fn: () => Promise<ToolResult | unknown>,
  call: ToolCall,
  options?: SelfHealOptions,
): Promise<SelfHealResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const fixes: string[] = [];
  let currentArgs: Record<string, unknown> = { ...call.args };

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      const result = await fn();

      const toolResult = result as ToolResult;
      if (toolResult && typeof toolResult === 'object' && 'error' in toolResult && toolResult.error) {
        const errorMsg = toolResult.error;
        const category = classifyToolError(errorMsg);

        if (category === ToolErrorCategory.Auth || category === ToolErrorCategory.NotFound) {
          return {
            succeeded: false,
            error: errorMsg,
            attempts: 0,
            fixes,
          };
        }

        if (attempt < opts.maxRetries) {
          if (category === ToolErrorCategory.BadArgs) {
            const fixed = fixToolArgs(currentArgs, errorMsg);
            if (fixed) {
              currentArgs = fixed;
              fixes.push(`attempt ${attempt + 1}: fixed args — ${errorMsg}`);
              continue;
            }
          }

          const delay = calculateDelay(attempt, opts.baseDelayMs);
          fixes.push(`attempt ${attempt + 1}: retrying after ${delay}ms — ${errorMsg}`);
          await sleep(delay);
          continue;
        }

        return {
          succeeded: false,
          error: errorMsg,
          attempts: attempt + 1,
          fixes,
        };
      }

      const realResult = toolResult && typeof toolResult === 'object' && 'result' in toolResult
        ? (toolResult as ToolResult).result
        : result;

      return {
        succeeded: true,
        result: realResult,
        attempts: attempt,
        fixes: fixes.length > 0 ? fixes : undefined,
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      const category = classifyToolError(errorMsg);

      if (category === ToolErrorCategory.Auth || category === ToolErrorCategory.NotFound) {
        return {
          succeeded: false,
          error: errorMsg,
          attempts: 0,
          fixes,
        };
      }

      if (attempt < opts.maxRetries) {
        if (category === ToolErrorCategory.BadArgs) {
          const fixed = fixToolArgs(currentArgs, errorMsg);
          if (fixed) {
            currentArgs = fixed;
            fixes.push(`attempt ${attempt + 1}: fixed args — ${errorMsg}`);
            continue;
          }
        }

        const delay = calculateDelay(attempt, opts.baseDelayMs);
        fixes.push(`attempt ${attempt + 1}: retrying after ${delay}ms — ${errorMsg}`);
        await sleep(delay);
        continue;
      }

      return {
        succeeded: false,
        error: errorMsg,
        attempts: attempt + 1,
        fixes,
      };
    }
  }

  return {
    succeeded: false,
    error: 'All retry attempts exhausted',
    attempts: opts.maxRetries + 1,
    fixes,
  };
}

function calculateDelay(attempt: number, baseMs: number): number {
  const delay = baseMs * Math.pow(2, attempt);
  const jitter = Math.random() * 250;
  return Math.min(delay + jitter, 30_000);
}
