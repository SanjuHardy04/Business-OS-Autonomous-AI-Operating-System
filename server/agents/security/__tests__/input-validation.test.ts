import { describe, it, expect } from 'bun:test';
import {
  validateType,
  detectPathTraversal,
  detectDangerousPatterns,
  findPathTraversalInArgs,
  validateArgsAgainstSchema,
  validateToolArgs,
} from '../input-validation';
import type { ValidationRule } from '../input-validation';

describe('validateType', () => {
  it('returns null for matching types', () => {
    expect(validateType('hello', 'string', 'x')).toBeNull();
    expect(validateType(42, 'number', 'x')).toBeNull();
    expect(validateType(true, 'boolean', 'x')).toBeNull();
    expect(validateType([1, 2], 'array', 'x')).toBeNull();
    expect(validateType({ a: 1 }, 'object', 'x')).toBeNull();
  });

  it('returns error for mismatched types', () => {
    expect(validateType(42, 'string', 'name')).toContain('must be a string');
    expect(validateType('hello', 'number', 'count')).toContain('must be a number');
    expect(validateType(1, 'boolean', 'flag')).toContain('must be a boolean');
    expect(validateType('not array', 'array', 'items')).toContain('must be an array');
    expect(validateType('not obj', 'object', 'config')).toContain('must be an object');
  });

  it('returns error for null/array as object', () => {
    expect(validateType(null, 'object', 'x')).toContain('must be an object');
    expect(validateType([], 'object', 'x')).toContain('must be an object');
  });
});

describe('detectPathTraversal', () => {
  it('detects Unix path traversal', () => {
    expect(detectPathTraversal('../etc/passwd')).toBe(true);
    expect(detectPathTraversal('../../config')).toBe(true);
  });

  it('detects Windows path traversal', () => {
    expect(detectPathTraversal('..\\config')).toBe(true);
    expect(detectPathTraversal('folder\\..\\..\\secret')).toBe(true);
  });

  it('detects URL-encoded traversal', () => {
    expect(detectPathTraversal('..%2fetc%2fpasswd')).toBe(true);
    expect(detectPathTraversal('..%5cwindow')).toBe(true);
  });

  it('detects absolute paths', () => {
    expect(detectPathTraversal('/etc/passwd')).toBe(true);
    expect(detectPathTraversal('/var/log')).toBe(true);
    expect(detectPathTraversal('/root/.ssh')).toBe(true);
    expect(detectPathTraversal('/proc/1/environ')).toBe(true);
  });

  it('detects Windows absolute paths', () => {
    expect(detectPathTraversal('C:\\Windows\\System32')).toBe(true);
  });

  it('allows safe paths', () => {
    expect(detectPathTraversal('hello.txt')).toBe(false);
    expect(detectPathTraversal('./local/file.md')).toBe(false);
    expect(detectPathTraversal('/tmp/workspace/file.txt')).toBe(false);
    expect(detectPathTraversal('data/reports/2024')).toBe(false);
  });
});

describe('detectDangerousPatterns', () => {
  it('detects script injection', () => {
    expect(detectDangerousPatterns('<script>evil()</script>')).toBe(true);
  });

  it('detects eval patterns', () => {
    expect(detectDangerousPatterns('eval(userInput)')).toBe(true);
    expect(detectDangerousPatterns('exec("rm -rf /")')).toBe(true);
    expect(detectDangerousPatterns('spawn("bash")')).toBe(true);
  });

  it('detects require/import patterns', () => {
    expect(detectDangerousPatterns('require("child_process")')).toBe(true);
    expect(detectDangerousPatterns('import("fs")')).toBe(true);
  });

  it('allows safe strings', () => {
    expect(detectDangerousPatterns('Hello world')).toBe(false);
    expect(detectDangerousPatterns('print("hello")')).toBe(false);
    expect(detectDangerousPatterns('x = 42')).toBe(false);
  });
});

describe('findPathTraversalInArgs', () => {
  it('detects traversal in common path keys', () => {
    const errs = findPathTraversalInArgs({ path: '../secret.txt' });
    expect(errs.length).toBe(1);
    expect(errs[0]).toContain('path');
  });

  it('detects traversal in custom keys', () => {
    const errs = findPathTraversalInArgs({ source: '/etc/passwd' });
    expect(errs.length).toBe(1);
    expect(errs[0]).toContain('source');
  });

  it('ignores safe values', () => {
    const errs = findPathTraversalInArgs({ path: 'safe.txt', name: 'test' });
    expect(errs.length).toBe(0);
  });
});

describe('validateArgsAgainstSchema', () => {
  const schema: Record<string, ValidationRule> = {
    name: { type: 'string', required: true },
    count: { type: 'number', maximum: 100, minimum: 1 },
    flag: { type: 'boolean' },
    tags: { type: 'array', items: { type: 'string', properties: {} } },
    color: { type: 'string', enum: ['red', 'green', 'blue'] },
    bio: { type: 'string', maxLength: 200, minLength: 1 },
  };

  it('validates required fields', () => {
    const errs = validateArgsAgainstSchema({ count: 5 }, schema);
    expect(errs).toContain('Missing required parameter "name"');
  });

  it('validates types', () => {
    const errs = validateArgsAgainstSchema({ name: 'test', count: 'not a number' } as any, schema);
    expect(errs.some(e => e.includes('must be a number'))).toBe(true);
  });

  it('validates enum values', () => {
    const errs = validateArgsAgainstSchema({ name: 'test', color: 'yellow' }, schema);
    expect(errs.some(e => e.includes('must be one of'))).toBe(true);
  });

  it('validates max/min number bounds', () => {
    const errs1 = validateArgsAgainstSchema({ name: 'test', count: 999 }, schema);
    expect(errs1.some(e => e.includes('exceeds maximum'))).toBe(true);

    const errs2 = validateArgsAgainstSchema({ name: 'test', count: -1 }, schema);
    expect(errs2.some(e => e.includes('below minimum'))).toBe(true);
  });

  it('validates string length constraints', () => {
    const errs1 = validateArgsAgainstSchema({ name: 'test', bio: '' }, schema);
    expect(errs1.some(e => e.includes('below min length'))).toBe(true);

    const errs2 = validateArgsAgainstSchema({ name: 'test', bio: 'x'.repeat(201) }, schema);
    expect(errs2.some(e => e.includes('exceeds max length'))).toBe(true);
  });

  it('passes valid args', () => {
    const errs = validateArgsAgainstSchema(
      { name: 'test', count: 50, flag: true, color: 'red', tags: [], bio: 'hello' },
      schema,
    );
    expect(errs.length).toBe(0);
  });

  it('validates nested object schemas', () => {
    const nestedSchema: Record<string, ValidationRule> = {
      config: {
        type: 'object',
        properties: {
          host: { type: 'string', required: true },
          port: { type: 'number', minimum: 1, maximum: 65535 },
        },
      },
    };
    const errs = validateArgsAgainstSchema({ config: { host: 'localhost', port: 99999 } }, nestedSchema);
    expect(errs.some(e => e.includes('exceeds maximum'))).toBe(true);
  });

  it('handles undefined optional fields', () => {
    const errs = validateArgsAgainstSchema({ name: 'test' }, schema);
    expect(errs.length).toBe(0);
  });
});

describe('validateToolArgs', () => {
  const tool = {
    name: 'delete_file',
    parameters: {
      path: { type: 'string', required: true, description: 'File path' },
      recursive: { type: 'boolean' },
    } as Record<string, unknown>,
  };

  it('passes valid args', () => {
    const result = validateToolArgs({ path: './tmp/file.txt', recursive: true }, tool);
    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it('blocks path traversal', () => {
    const result = validateToolArgs({ path: '../etc/passwd' }, tool);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('Path traversal'))).toBe(true);
  });

  it('blocks missing required fields', () => {
    const result = validateToolArgs({ recursive: true }, tool);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('Missing required'))).toBe(true);
  });

  it('enforces global max string length', () => {
    const result = validateToolArgs(
      { path: 'x'.repeat(20000) },
      tool,
      { maxStringLength: 1000 },
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('exceeds max string length'))).toBe(true);
  });

  it('detects dangerous patterns when enabled', () => {
    const result = validateToolArgs(
      { path: 'hello', cmd: '<script>alert(1)</script>' },
      tool,
      { checkDangerousPatterns: true },
    );
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('Dangerous pattern'))).toBe(true);
  });

  it('validates against parameters schema', () => {
    const writeTool = {
      name: 'write_file',
      parameters: {
        filename: { type: 'string', required: true, maxLength: 100 } as ValidationRule,
        content: { type: 'string', required: true, maxLength: 10000 } as ValidationRule,
      } as unknown as Record<string, unknown>,
    };
    const result = validateToolArgs({ filename: 'test.txt', content: 'hello' }, writeTool);
    expect(result.valid).toBe(true);
  });

  it('handles empty args and empty schema', () => {
    const result = validateToolArgs({}, { name: 'noop', parameters: {} });
    expect(result.valid).toBe(true);
  });
});
