import { describe, test, expect } from 'bun:test';

import {
  detectBadJson,
  autoFixJson,
  buildCorrectivePrompt,
  recoverBadJson,
  isValidJson,
  BadJsonBlock,
  AutoFixResult,
  RecoveryResult,
} from '../bad-json';

describe('isValidJson', () => {
  test('returns true for valid JSON object', () => {
    expect(isValidJson('{"name":"test","value":42}')).toBe(true);
  });

  test('returns true for valid JSON array', () => {
    expect(isValidJson('[1,2,3]')).toBe(true);
  });

  test('returns true for valid nested JSON', () => {
    expect(isValidJson('{"a":{"b":{"c":1}}}')).toBe(true);
  });

  test('returns true for valid JSON with null/boolean/numbers', () => {
    expect(isValidJson('{"str":"hello","num":42,"bool":true,"n":null,"arr":[]}')).toBe(true);
  });

  test('returns false for trailing comma', () => {
    expect(isValidJson('{"a":1,}')).toBe(false);
  });

  test('returns false for unquoted key', () => {
    expect(isValidJson('{a:1}')).toBe(false);
  });

  test('returns false for single quotes', () => {
    expect(isValidJson("{'a':1}")).toBe(false);
  });

  test('returns false for truncated JSON', () => {
    expect(isValidJson('{"a":1, "b":')).toBe(false);
  });

  test('returns false for empty string', () => {
    expect(isValidJson('')).toBe(false);
  });

  test('returns false for garbage', () => {
    expect(isValidJson('not json at all')).toBe(false);
  });
});

describe('detectBadJson', () => {
  test('returns empty array for text with no JSON blocks', () => {
    const result = detectBadJson('This is plain text with no JSON.');
    expect(result).toEqual([]);
  });

  test('returns empty array for valid JSON blocks', () => {
    const text = 'Response: ```tool_call\n{"name":"test","arguments":{"x":1}}\n```';
    const result = detectBadJson(text);
    expect(result).toEqual([]);
  });

  test('detects malformed JSON in tool_call block', () => {
    const text = 'Response: ```tool_call\n{name:"test",arguments:{x:1}}\n```';
    const result = detectBadJson(text);
    expect(result).toHaveLength(1);
    expect(result[0].raw).toContain('name:"test"');
    expect(result[0].index).toBeGreaterThanOrEqual(0);
    expect(result[0].error).toBeTruthy();
  });

  test('detects malformed JSON in json fence', () => {
    const text = 'Here is the data:\n```json\n{"a":1,}\n```';
    const result = detectBadJson(text);
    expect(result).toHaveLength(1);
    expect(result[0].raw).toContain('"a":1,');
  });

  test('detects multiple bad JSON blocks', () => {
    const text = 'First: ```json\n{key:"val1"}\n```\nSecond: ```tool_call\n{key:"val2"}\n```';
    const result = detectBadJson(text);
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  test('detects bare JSON (no fences) with trailing comma', () => {
    const text = 'Some text {"a":1,} more text';
    const result = detectBadJson(text);
    expect(result).toHaveLength(1);
    expect(result[0].raw).toContain('"a":1,');
  });

  test('ignores valid JSON outside fences', () => {
    const text = 'Config: {"port": 3000} is valid.';
    const result = detectBadJson(text);
    expect(result).toEqual([]);
  });
});

describe('autoFixJson', () => {
  test('fixes trailing comma in object', () => {
    const result = autoFixJson('{"a":1,}');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"a":1}');
  });

  test('fixes trailing comma in array', () => {
    const result = autoFixJson('[1,2,3,]');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('[1,2,3]');
  });

  test('fixes unquoted keys', () => {
    const result = autoFixJson('{name:"test",value:42}');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"name":"test","value":42}');
  });

  test('fixes single quotes to double quotes', () => {
    const result = autoFixJson("{'name':'test','value':42}");
    expect(result.success).toBe(true);
    const parsed = JSON.parse(result.fixed!);
    expect(parsed.name).toBe('test');
    expect(parsed.value).toBe(42);
  });

  test('strips single-line comments', () => {
    const result = autoFixJson('{"a":1 // comment\n}');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"a":1}');
  });

  test('strips multi-line comments', () => {
    const result = autoFixJson('{"a":1 /* comment */, "b":2}');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"a":1 , "b":2}');
  });

  test('fixes truncated JSON with missing closing', () => {
    const result = autoFixJson('{"a":1, "b":');
    expect(result.success).toBe(true);
    const parsed = JSON.parse(result.fixed!);
    expect(parsed.a).toBe(1);
  });

  test('applies all fixes together', () => {
    const result = autoFixJson("{'name':'test',\n  'items':[1,2,3,]\n}");
    expect(result.success).toBe(true);
    const parsed = JSON.parse(result.fixed!);
    expect(parsed.name).toBe('test');
    expect(parsed.items).toEqual([1, 2, 3]);
  });

  test('reports fixes applied in the result', () => {
    const result = autoFixJson('{name:"test",}');
    expect(result.success).toBe(true);
    expect(result.fixes.length).toBeGreaterThanOrEqual(1);
  });

  test('fails for completely garbage input', () => {
    const result = autoFixJson('this is not json at all and cannot be fixed');
    expect(result.success).toBe(false);
    expect(result.fixed).toBeUndefined();
  });
});

describe('buildCorrectivePrompt', () => {
  test('includes the error message and raw input', () => {
    const prompt = buildCorrectivePrompt('{bad json}', 'Unexpected token', 1);
    expect(prompt).toContain('bad json');
    expect(prompt).toContain('Unexpected token');
  });

  test('mentions retry count', () => {
    const prompt1 = buildCorrectivePrompt('{bad}', 'err', 1);
    const prompt2 = buildCorrectivePrompt('{bad}', 'err', 3);
    expect(prompt2).not.toBe(prompt1);
  });

  test('includes warning at max retries', () => {
    const prompt = buildCorrectivePrompt('{bad}', 'err', 3);
    expect(prompt).toContain('LAST');
    expect(prompt).toContain('valid JSON');
  });
});

describe('recoverBadJson', () => {
  test('returns same text when no bad JSON found', async () => {
    const result = await recoverBadJson('This is fine.');
    expect(result.fixed).toBe(true);
    expect(result.correctedText).toBe('This is fine.');
  });

  test('auto-fixes malformed JSON and returns corrected text', async () => {
    const text = 'Result: ```tool_call\n{"name":"test","arguments":{"x":1,}}\n```';
    const result = await recoverBadJson(text);
    expect(result.fixed).toBe(true);
    expect(result.appliedAutoFix).toBe(true);
    expect(result.correctedText).not.toContain('"x":1,,');
  });

  test('returns corrective prompt when auto-fix fails', async () => {
    const text = '```tool_call\n{total garbage that is not json}\n```';
    const result = await recoverBadJson(text);
    expect(result.fixed).toBe(false);
    expect(result.correctivePrompt).toBeTruthy();
  });

  test('respects max retry attempts', async () => {
    const text = '```json\n{completely broken}\n```';
    const result = await recoverBadJson(text, { maxCorrectiveRetries: 0 });
    expect(result.fixed).toBe(false);
    expect(result.attempts).toBeLessThanOrEqual(1);
  });

  test('handles text with mixed valid and invalid JSON', async () => {
    const text = 'Valid: ```json\n{"ok":true}\n```\nInvalid: ```json\n{bad:true}\n```';
    const result = await recoverBadJson(text);
    expect(result.fixed).toBe(true);
    expect(result.correctedText).toContain('"ok":true');
  });
});

describe('Edge cases', () => {
  test('handles deeply nested JSON fix', () => {
    const result = autoFixJson("{'a':{'b':{'c':[1,2,]}}}");
    expect(result.success).toBe(true);
    const parsed = JSON.parse(result.fixed!);
    expect(parsed.a.b.c).toEqual([1, 2]);
  });

  test('fixes JSON with trailing garbage', () => {
    const result = autoFixJson('{"a":1} and some trailing text');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"a":1}');
  });

  test('detectBadJson with empty string', () => {
    expect(detectBadJson('')).toEqual([]);
  });

  test('handles JSON with escaped quotes', () => {
    expect(isValidJson('{"msg":"hello \\"world\\""}')).toBe(true);
  });

  test('autoFixJson with string that already passes', () => {
    const result = autoFixJson('{"valid":true}');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('{"valid":true}');
    expect(result.fixes).toContain('already valid');
  });
});
