import { describe, test, expect } from 'bun:test';
import { validateUrl, sanitizeSelector, checkNavigationsPerMinute, truncateContent } from '../security';

describe('validateUrl', () => {
  test('accepts valid https URL', () => {
    const result = validateUrl('https://example.com/page');
    expect(result.valid).toBe(true);
    expect(result.sanitizedUrl).toBe('https://example.com/page');
  });

  test('accepts valid http URL', () => {
    const result = validateUrl('http://example.com');
    expect(result.valid).toBe(true);
  });

  test('rejects javascript: protocol', () => {
    const result = validateUrl('javascript:alert(1)');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Blocked');
  });

  test('rejects file: protocol', () => {
    const result = validateUrl('file:///etc/passwd');
    expect(result.valid).toBe(false);
  });

  test('rejects data: protocol', () => {
    const result = validateUrl('data:text/html,<script>alert(1)</script>');
    expect(result.valid).toBe(false);
  });

  test('rejects blob: protocol', () => {
    const result = validateUrl('blob:null/uuid');
    expect(result.valid).toBe(false);
  });

  test('rejects localhost', () => {
    const result = validateUrl('http://localhost:3000/admin');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('blocked');
  });

  test('rejects 127.0.0.1', () => {
    const result = validateUrl('http://127.0.0.1:8080/');
    expect(result.valid).toBe(false);
  });

  test('rejects private IP 192.168.x.x', () => {
    const result = validateUrl('http://192.168.1.1/admin');
    expect(result.valid).toBe(false);
  });

  test('rejects private IP 10.x.x.x', () => {
    const result = validateUrl('http://10.0.0.1/');
    expect(result.valid).toBe(false);
  });

  test('rejects empty string', () => {
    const result = validateUrl('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('non-empty');
  });

  test('rejects malformed URL', () => {
    const result = validateUrl('not a url');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('protocol');
  });

  test('rejects URL exceeding max length', () => {
    const long = 'https://x.com/' + 'a'.repeat(9000);
    const result = validateUrl(long);
    expect(result.valid).toBe(false);
  });

  test('accepts url with query params', () => {
    const result = validateUrl('https://example.com/search?q=test&page=2');
    expect(result.valid).toBe(true);
  });

  test('trims whitespace', () => {
    const result = validateUrl('  https://example.com  ');
    expect(result.valid).toBe(true);
    expect(result.sanitizedUrl).toBe('https://example.com');
  });

  test('rejects non-string input', () => {
    const result = validateUrl(undefined as any);
    expect(result.valid).toBe(false);
  });
});

describe('sanitizeSelector', () => {
  test('passes normal CSS selector', () => {
    expect(sanitizeSelector('#main .content > p')).toBe('#main .content > p');
  });

  test('passes simple tag selector', () => {
    expect(sanitizeSelector('button')).toBe('button');
  });

  test('passes attribute selector', () => {
    expect(sanitizeSelector('[data-testid="submit"]')).toBe('[data-testid="submit"]');
  });

  test('rejects empty selector', () => {
    expect(sanitizeSelector('')).toBe('');
  });

  test('rejects quote-leading selector (injection)', () => {
    expect(sanitizeSelector("'; drop table users; --")).toBe('');
  });

  test('rejects angle-bracket leading selector (HTML injection)', () => {
    expect(sanitizeSelector('<script>alert(1)</script>')).toBe('');
  });

  test('rejects selector containing secret/value pattern', () => {
    expect(sanitizeSelector('input[name="password"] value')).toBe('');
  });

  test('truncates long selectors', () => {
    const long = 'div'.repeat(500);
    const result = sanitizeSelector(long);
    expect(result.length).toBeLessThanOrEqual(1000);
  });

  test('rejects non-string input', () => {
    expect(sanitizeSelector(undefined as any)).toBe('');
  });
});

describe('checkNavigationsPerMinute', () => {
  test('allows navigation within limit', () => {
    const result = checkNavigationsPerMinute([], 10);
    expect(result.allowed).toBe(true);
    expect(result.timestamps).toHaveLength(1);
  });

  test('blocks navigation exceeding limit', () => {
    const timestamps = Array.from({ length: 10 }, (_, i) => Date.now() - 1000 * i);
    const result = checkNavigationsPerMinute(timestamps, 10);
    expect(result.allowed).toBe(false);
    expect(result.timestamps).toHaveLength(10);
  });

  test('ignores timestamps older than 1 minute', () => {
    const old = Date.now() - 120_000;
    const recent = Date.now() - 10_000;
    const timestamps = [old, recent];
    const result = checkNavigationsPerMinute(timestamps, 10);
    expect(result.allowed).toBe(true);
    expect(result.timestamps).toHaveLength(2);
  });
});

describe('truncateContent', () => {
  const sample = 'Hello World!';

  test('returns content unchanged when under limit', () => {
    const result = truncateContent(sample, 1000);
    expect(result.content).toBe(sample);
    expect(result.truncated).toBe(false);
    expect(result.originalBytes).toBe(12);
  });

  test('truncates content exceeding limit', () => {
    const large = 'a'.repeat(10_000);
    const result = truncateContent(large, 100);
    expect(result.truncated).toBe(true);
    expect(result.content.length).toBeLessThan(200);
    expect(result.originalBytes).toBe(10_000);
  });

  test('handles empty string', () => {
    const result = truncateContent('', 100);
    expect(result.content).toBe('');
    expect(result.truncated).toBe(false);
    expect(result.originalBytes).toBe(0);
  });

  test('handles exact boundary', () => {
    const text = 'a'.repeat(100);
    const result = truncateContent(text, 100);
    expect(result.truncated).toBe(false);
    expect(result.content.length).toBe(100);
  });
});
