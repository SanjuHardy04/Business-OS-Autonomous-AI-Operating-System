import { describe, test, expect } from 'bun:test';

import {
  classifyToolError,
  ToolErrorCategory,
  fixToolArgs,
  selfHealToolCall,
} from '../self-heal-tools';

describe('classifyToolError', () => {
  test('classifies timeout as Transient', () => {
    expect(classifyToolError('Request timed out after 120s')).toBe(ToolErrorCategory.Transient);
    expect(classifyToolError('connect ETIMEDOUT')).toBe(ToolErrorCategory.Transient);
    expect(classifyToolError('read ECONNRESET')).toBe(ToolErrorCategory.Transient);
    expect(classifyToolError('connect ECONNREFUSED')).toBe(ToolErrorCategory.Transient);
    expect(classifyToolError('getaddrinfo ENOTFOUND')).toBe(ToolErrorCategory.Transient);
    expect(classifyToolError('EAGAIN')).toBe(ToolErrorCategory.Transient);
  });

  test('classifies missing/invalid params as BadArgs', () => {
    expect(classifyToolError('Missing required field: name')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('expected string, got number')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('Invalid parameter: id')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('Unknown field: foo')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('Unexpected field: bar')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('name is required')).toBe(ToolErrorCategory.BadArgs);
    expect(classifyToolError('must be a valid email')).toBe(ToolErrorCategory.BadArgs);
  });

  test('classifies auth errors as Auth', () => {
    expect(classifyToolError('Unauthorized')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('Forbidden')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('Invalid API key')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('Authentication failed')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('permission denied')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('access denied')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('HTTP 403')).toBe(ToolErrorCategory.Auth);
    expect(classifyToolError('HTTP 401')).toBe(ToolErrorCategory.Auth);
  });

  test('classifies rate limits as RateLimit', () => {
    expect(classifyToolError('Rate limit exceeded')).toBe(ToolErrorCategory.RateLimit);
    expect(classifyToolError('Too many requests')).toBe(ToolErrorCategory.RateLimit);
    expect(classifyToolError('HTTP 429')).toBe(ToolErrorCategory.RateLimit);
    expect(classifyToolError('quota exceeded')).toBe(ToolErrorCategory.RateLimit);
  });

  test('classifies not found as NotFound', () => {
    expect(classifyToolError('Not found')).toBe(ToolErrorCategory.NotFound);
    expect(classifyToolError('User 42 not found')).toBe(ToolErrorCategory.NotFound);
    expect(classifyToolError('No such file')).toBe(ToolErrorCategory.NotFound);
    expect(classifyToolError('Record does not exist')).toBe(ToolErrorCategory.NotFound);
    expect(classifyToolError('HTTP 404')).toBe(ToolErrorCategory.NotFound);
  });

  test('classifies server errors as Internal', () => {
    expect(classifyToolError('Internal server error')).toBe(ToolErrorCategory.Internal);
    expect(classifyToolError('HTTP 500')).toBe(ToolErrorCategory.Internal);
    expect(classifyToolError('unexpected error')).toBe(ToolErrorCategory.Internal);
  });

  test('classifies unknown errors as Unknown', () => {
    expect(classifyToolError('Something weird happened')).toBe(ToolErrorCategory.Unknown);
    expect(classifyToolError('')).toBe(ToolErrorCategory.Unknown);
  });
});

describe('fixToolArgs', () => {
  test('returns null for empty args when no fix possible', () => {
    expect(fixToolArgs({}, 'error', {})).toBeNull();
  });

  test('fixes missing required field from similarly named field', () => {
    const args = { userName: 'john', userAge: 30 };
    const fixed = fixToolArgs(args, 'Missing required field: name');
    expect(fixed).not.toBeNull();
    expect(fixed?.name).toBe('john');
  });

  test('corrects wrong type: string to number', () => {
    const args = { count: '42' };
    const fixed = fixToolArgs(args, 'expected number, got string');
    expect(fixed).not.toBeNull();
    expect(fixed?.count).toBe(42);
  });

  test('corrects wrong type: number to string', () => {
    const args = { name: 123 };
    const fixed = fixToolArgs(args, 'expected string, got number');
    expect(fixed).not.toBeNull();
    expect(fixed?.name).toBe('123');
  });

  test('corrects wrong type: string to boolean', () => {
    const args = { active: 'true' };
    const fixed = fixToolArgs(args, 'expected boolean, got string');
    expect(fixed).not.toBeNull();
    expect(fixed?.active).toBe(true);
  });

  test('strips empty required values', () => {
    const args = { name: '', email: 'test@test.com' };
    const fixed = fixToolArgs(args, 'name is required');
    expect(fixed).not.toBeNull();
    expect(fixed?.name).toBeUndefined();
  });

  test('removes unknown fields when schema provided', () => {
    const schema = { type: 'object', properties: { name: {}, age: {} } };
    const args = { name: 'test', age: 25, extraField: 'bad' };
    const fixed = fixToolArgs(args, 'Unknown field: extraField', schema);
    expect(fixed).not.toBeNull();
    expect(fixed?.name).toBe('test');
    expect(fixed?.age).toBe(25);
    expect(fixed).not.toHaveProperty('extraField');
  });

  test('applies multiple fixes together', () => {
    const args = { userName: 'john', count: '42', extra: 'bad' };
    const schema = { type: 'object', properties: { name: {}, count: {} } };
    const fixed = fixToolArgs(args, 'Missing required field: name, Unknown field: extra', schema);
    expect(fixed).not.toBeNull();
    expect(fixed?.name).toBe('john');
    expect(fixed).not.toHaveProperty('extra');
    expect(fixed).not.toHaveProperty('userName');
  });

  test('returns null when no fix matches', () => {
    const args = { name: 'test' };
    const fixed = fixToolArgs(args, 'Some cryptic error');
    expect(fixed).toBeNull();
  });
});

describe('selfHealToolCall', () => {
  test('returns success on first attempt', async () => {
    const fn = async () => ({ toolCallId: 'tc_1', name: 'test', result: 'ok', duration: 10 });
    const result = await selfHealToolCall(fn, { id: '1', name: 'test', args: {} });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('ok');
    expect(result.attempts).toBe(0);
  });

  test('retries BadArgs error with fixed params and succeeds', async () => {
    let attempt = 0;
    const fn = async () => {
      attempt++;
      if (attempt === 1) {
        throw new Error('Missing required field: name');
      }
      return { toolCallId: 'tc_1', name: 'test', result: 'ok', duration: 10 };
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: { userName: 'john' },
    });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('ok');
    expect(result.attempts).toBe(1);
    expect(result.fixes?.length).toBeGreaterThanOrEqual(1);
  });

  test('retries Transient error with backoff and succeeds', async () => {
    let attempt = 0;
    const fn = async () => {
      attempt++;
      if (attempt === 1) {
        throw new Error('Request timed out');
      }
      return { toolCallId: 'tc_1', name: 'test', result: 'ok', duration: 10 };
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: { x: 1 },
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('ok');
    expect(result.attempts).toBe(1);
  });

  test('fails immediately on Auth error', async () => {
    const fn = async () => {
      throw new Error('Unauthorized');
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: {},
    }, { maxRetries: 3, baseDelayMs: 10 });
    expect(result.succeeded).toBe(false);
    expect(result.attempts).toBe(0);
    expect(result.error).toContain('Unauthorized');
  });

  test('fails immediately on NotFound error', async () => {
    const fn = async () => {
      throw new Error('Not found');
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: {},
    }, { maxRetries: 3, baseDelayMs: 10 });
    expect(result.succeeded).toBe(false);
    expect(result.attempts).toBe(0);
  });

  test('exhausts retries for Transient errors', async () => {
    let callCount = 0;
    const fn = async () => {
      callCount++;
      throw new Error('Request timed out');
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: {},
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.succeeded).toBe(false);
    expect(result.attempts).toBe(3);
    expect(callCount).toBe(3);
  });

  test('retries Internal errors', async () => {
    let attempt = 0;
    const fn = async () => {
      attempt++;
      if (attempt === 1) throw new Error('Internal server error');
      return { toolCallId: 'tc_1', name: 'test', result: 'recovered', duration: 10 };
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: {},
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('recovered');
    expect(result.attempts).toBe(1);
  });

  test('handles ToolResult with error string (not thrown)', async () => {
    let attempt = 0;
    const fn = async () => {
      attempt++;
      if (attempt === 1) {
        return { toolCallId: 'tc_1', name: 'test', result: null, error: 'Request timed out', duration: 10 };
      }
      return { toolCallId: 'tc_1', name: 'test', result: 'ok', duration: 10 };
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: {},
    }, { maxRetries: 2, baseDelayMs: 10 });
    expect(result.succeeded).toBe(true);
    expect(result.result).toBe('ok');
  });

  test('uses default options', async () => {
    const fn = async () => ({ toolCallId: 'tc_1', name: 'test', result: 'default', duration: 10 });
    const result = await selfHealToolCall(fn, { id: '1', name: 'test', args: {} });
    expect(result.succeeded).toBe(true);
  });

  test('if fixToolArgs returns null for BadArgs, does not retry', async () => {
    const fn = async () => {
      throw new Error('Missing required field: name');
    };
    const result = await selfHealToolCall(fn, {
      id: '1', name: 'test', args: { unrelated: 'data' },
    }, { maxRetries: 3, baseDelayMs: 10 });
    expect(result.succeeded).toBe(false);
  });
});
