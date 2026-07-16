import { describe, test, expect } from 'bun:test';

import {
  detectUnicodeErrors,
  autoFixUnicode,
  recoverUnicode,
  normalizeUnicode,
  UnicodeErrorType,
} from '../unicode';

describe('detectUnicodeErrors', () => {
  test('returns empty for clean ASCII text', () => {
    expect(detectUnicodeErrors('Hello, world!')).toEqual([]);
  });

  test('returns empty for valid UTF-8 with emoji', () => {
    expect(detectUnicodeErrors('Hello 😊 world 🌍')).toEqual([]);
  });

  test('returns empty for valid CJK text', () => {
    expect(detectUnicodeErrors('日本語のテキスト')).toEqual([]);
  });

  test('detects null bytes', () => {
    const result = detectUnicodeErrors('hello\x00world');
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result.some(e => e.type === UnicodeErrorType.NullByte)).toBe(true);
  });

  test('detects replacement characters above threshold', () => {
    const text = 'A�B�C�D�E�F'; // 6 replacement chars, threshold is 3
    const result = detectUnicodeErrors(text);
    expect(result.some(e => e.type === UnicodeErrorType.ReplacementChar)).toBe(true);
  });

  test('does not flag single replacement char', () => {
    const result = detectUnicodeErrors('A�B');
    expect(result.every(e => e.type !== UnicodeErrorType.ReplacementChar)).toBe(true);
  });

  test('detects control characters (except \\n\\r\\t)', () => {
    const text = 'hello\x01world\x02test';
    const result = detectUnicodeErrors(text);
    expect(result.some(e => e.type === UnicodeErrorType.ControlChar)).toBe(true);
  });

  test('does not flag newline/tab/carriage-return', () => {
    const result = detectUnicodeErrors('line1\nline2\ttest\r\n');
    expect(result.every(e => e.type !== UnicodeErrorType.ControlChar)).toBe(true);
  });

  test('detects zalgo text with excessive combining marks', () => {
    const zalgo = 'H' + '\u0300\u0301\u0302\u0303\u0304\u0305\u0306';
    const result = detectUnicodeErrors(zalgo);
    expect(result.some(e => e.type === UnicodeErrorType.Zalgo)).toBe(true);
  });

  test('does not flag normal combining marks', () => {
    const result = detectUnicodeErrors('caf\u00e9');
    expect(result.every(e => e.type !== UnicodeErrorType.Zalgo)).toBe(true);
  });

  test('detects incomplete escape sequences', () => {
    const text = 'test \\u123 incomplete';
    const result = detectUnicodeErrors(text);
    expect(result.some(e => e.type === UnicodeErrorType.IncompleteEscape)).toBe(true);
  });

  test('returns multiple error types at once', () => {
    const text = 'hello\x00world with \uFFFD\uFFFD\uFFFD\uFFFD and \x01chars';
    const result = detectUnicodeErrors(text);
    expect(result.length).toBeGreaterThanOrEqual(2);
  });
});

describe('autoFixUnicode', () => {
  test('passes through clean text unchanged', () => {
    const result = autoFixUnicode('Hello, world!');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('Hello, world!');
  });

  test('strips null bytes', () => {
    const result = autoFixUnicode('hello\x00world');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('helloworld');
  });

  test('strips control characters', () => {
    const result = autoFixUnicode('hello\x01world\x02');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('helloworld');
  });

  test('preserves newlines and tabs', () => {
    const result = autoFixUnicode('line1\nline2\ttest\r\n');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('line1\nline2\ttest\r\n');
  });

  test('fixes zalgo by limiting combining marks', () => {
    const zalgo = 'He' + '\u0300\u0301\u0302\u0303\u0304\u0305\u0306' + 'llo';
    const result = autoFixUnicode(zalgo);
    expect(result.success).toBe(true);
    expect(result.fixed!.length).toBeLessThan(zalgo.length);
  });

  test('reports fixes applied', () => {
    const result = autoFixUnicode('hello\x00world\x01test');
    expect(result.fixes.length).toBeGreaterThanOrEqual(1);
  });

  test('handles empty string', () => {
    const result = autoFixUnicode('');
    expect(result.success).toBe(true);
    expect(result.fixed).toBe('');
  });

  test('fixes replacement chars', () => {
    const result = autoFixUnicode('test\uFFFD\uFFFD\uFFFD\uFFFDdata');
    expect(result.success).toBe(true);
  });
});

describe('normalizeUnicode', () => {
  test('NFC normalization composes characters', () => {
    const decomposed = 'caf\u0065\u0301'; // caf + e + combining acute = "café" decomposed
    const result = normalizeUnicode(decomposed);
    expect(result).toBe('caf\u00e9');
  });

  test('passes through already normalized text', () => {
    const result = normalizeUnicode('Hello, world!');
    expect(result).toBe('Hello, world!');
  });

  test('handles empty string', () => {
    expect(normalizeUnicode('')).toBe('');
  });
});

describe('recoverUnicode', () => {
  test('returns clean text with no errors', async () => {
    const result = await recoverUnicode('Hello, world!');
    expect(result.fixed).toBe(true);
    expect(result.correctedText).toBe('Hello, world!');
    expect(result.appliedAutoFix).toBe(false);
  });

  test('auto-fixes text with null bytes', async () => {
    const result = await recoverUnicode('hello\x00world');
    expect(result.fixed).toBe(true);
    expect(result.correctedText).toBe('helloworld');
    expect(result.appliedAutoFix).toBe(true);
  });

  test('auto-fixes text with control chars', async () => {
    const result = await recoverUnicode('hello\x01world\x02');
    expect(result.fixed).toBe(true);
    expect(result.correctedText).toBe('helloworld');
  });

  test('strips all corruption leaving valid content', async () => {
    const corruption = '\x00' + '\uFFFD'.repeat(10) + '\x01\x02\x03';
    const result = await recoverUnicode(corruption);
    expect(result.fixed).toBe(true);
    expect(result.appliedAutoFix).toBe(true);
    expect(result.correctedText).toBe('');
  });

  test('handles mixed valid and corrupted text', async () => {
    const text = 'Valid text here.\x00Then corrupted.\x01More valid.';
    const result = await recoverUnicode(text);
    expect(result.fixed).toBe(true);
    expect(result.correctedText).not.toContain('\x00');
    expect(result.correctedText).not.toContain('\x01');
    expect(result.correctedText).toContain('Valid text');
  });

  test('applies multiple fix passes for complex corruption', async () => {
    const text = 'hello\x00world\uFFFD\uFFFD\uFFFD\uFFFDtest\x01end';
    const result = await recoverUnicode(text);
    expect(result.fixed).toBe(true);
    expect(result.correctedText).not.toContain('\x00');
    expect(result.correctedText).toContain('hello');
  });
});
