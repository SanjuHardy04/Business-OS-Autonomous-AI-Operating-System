import { describe, test, expect } from 'bun:test';

import {
  rejectNUL,
  quoteShellArg,
  quoteShellArgs,
  buildShellCommand,
  validateSandboxName,
  sanitizeOutput,
  detectShellInjection,
  validateRunnerInput,
} from '../runner';

describe('rejectNUL', () => {
  test('passes through clean string', () => {
    expect(() => rejectNUL('hello world')).not.toThrow();
  });

  test('throws on NUL byte in string', () => {
    expect(() => rejectNUL('hello\x00world')).toThrow('NUL byte');
  });

  test('throws on string starting with NUL', () => {
    expect(() => rejectNUL('\x00leading')).toThrow('NUL byte');
  });

  test('throws on string ending with NUL', () => {
    expect(() => rejectNUL('trailing\x00')).toThrow('NUL byte');
  });

  test('throws on multiple NUL bytes', () => {
    expect(() => rejectNUL('\x00a\x00b\x00')).toThrow('NUL byte');
  });

  test('handles empty string', () => {
    expect(() => rejectNUL('')).not.toThrow();
  });
});

describe('quoteShellArg', () => {
  test('wraps simple arg in single quotes', () => {
    expect(quoteShellArg('hello')).toBe("'hello'");
  });

  test('handles arg with single quote', () => {
    expect(quoteShellArg("it's")).toBe("'it'\\''s'");
  });

  test('handles empty string', () => {
    expect(quoteShellArg('')).toBe("''");
  });

  test('handles arg with spaces', () => {
    expect(quoteShellArg('hello world')).toBe("'hello world'");
  });

  test('handles arg with special chars', () => {
    expect(quoteShellArg('$HOME/file.txt')).toBe("'$HOME/file.txt'");
    expect(quoteShellArg('back`tick')).toBe("'back`tick'");
  });

  test('handles arg with newline', () => {
    expect(quoteShellArg('line1\nline2')).toBe("'line1\nline2'");
  });

  test('handles arg with only special chars', () => {
    expect(quoteShellArg("'")).toBe("''\\'''");
  });
});

describe('quoteShellArgs', () => {
  test('joins multiple args', () => {
    expect(quoteShellArgs(['a', 'b', 'c'])).toBe("'a' 'b' 'c'");
  });

  test('handles args with spaces', () => {
    expect(quoteShellArgs(['hello world', 'test'])).toBe("'hello world' 'test'");
  });

  test('handles empty array', () => {
    expect(quoteShellArgs([])).toBe('');
  });

  test('handles single arg', () => {
    expect(quoteShellArgs(['only'])).toBe("'only'");
  });
});

describe('buildShellCommand', () => {
  test('builds command with args', () => {
    const cmd = buildShellCommand('grep', ['hello', '/path/file']);
    expect(cmd).toBe("grep 'hello' '/path/file'");
  });

  test('builds command without args', () => {
    const cmd = buildShellCommand('ls', []);
    expect(cmd).toBe('ls');
  });

  test('throws on invalid command name with spaces', () => {
    expect(() => buildShellCommand('my command', [])).toThrow('Invalid command name');
  });

  test('throws on invalid command name with special chars', () => {
    expect(() => buildShellCommand('cmd;rm -rf /', [])).toThrow('Invalid command name');
  });

  test('allows command with path separators', () => {
    const cmd = buildShellCommand('/usr/bin/grep', ['pattern']);
    expect(cmd).toBe("/usr/bin/grep 'pattern'");
  });

  test('allows command with dots', () => {
    const cmd = buildShellCommand('./script.sh', []);
    expect(cmd).toBe('./script.sh');
  });

  test('quotes args with shell metacharacters', () => {
    const cmd = buildShellCommand('echo', ['$HOME', '$(whoami)']);
    expect(cmd).toBe("echo '$HOME' '$(whoami)'");
  });
});

describe('validateSandboxName', () => {
  test('accepts simple alphanumeric name', () => {
    expect(validateSandboxName('sandbox1')).toBe('sandbox1');
  });

  test('accepts name with hyphens and underscores', () => {
    expect(validateSandboxName('my-sandbox_test')).toBe('my-sandbox_test');
  });

  test('rejects name with dots (path traversal)', () => {
    expect(() => validateSandboxName('../etc/passwd')).toThrow('Invalid sandbox name');
  });

  test('rejects name with slashes', () => {
    expect(() => validateSandboxName('sandbox/../etc')).toThrow('Invalid sandbox name');
  });

  test('rejects name with backslashes', () => {
    expect(() => validateSandboxName('..\\..\\etc')).toThrow('Invalid sandbox name');
  });

  test('rejects empty string', () => {
    expect(() => validateSandboxName('')).toThrow('Sandbox name is required');
  });

  test('rejects null', () => {
    expect(() => validateSandboxName(null as any)).toThrow('Sandbox name is required');
  });

  test('rejects whitespace name', () => {
    expect(() => validateSandboxName('sand box')).toThrow('Invalid sandbox name');
  });

  test('rejects name starting with dot', () => {
    expect(() => validateSandboxName('.hidden')).toThrow('Invalid sandbox name');
  });
});

describe('sanitizeOutput', () => {
  test('passes through clean output', () => {
    expect(sanitizeOutput('hello world')).toBe('hello world');
  });

  test('redacts API keys from output', () => {
    const out = sanitizeOutput('Key: sk-ant-0123456789abcdef0123456789abcdef012345');
    expect(out).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(out).not.toContain('sk-ant-');
  });

  test('handles empty string', () => {
    expect(sanitizeOutput('')).toBe('');
  });

  test('handles non-string as passthrough', () => {
    expect(sanitizeOutput(null as any)).toBe(null as any);
    expect(sanitizeOutput(undefined as any)).toBe(undefined as any);
  });
});

describe('detectShellInjection', () => {
  test('returns false for clean input', () => {
    expect(detectShellInjection('hello world')).toBe(false);
  });

  test('detects semicolon injection', () => {
    expect(detectShellInjection('hello; rm -rf /')).toBe(true);
  });

  test('detects pipe injection', () => {
    expect(detectShellInjection('hello | whoami')).toBe(true);
  });

  test('detects backtick injection', () => {
    expect(detectShellInjection('hello `whoami`')).toBe(true);
  });

  test('detects dollar substitution', () => {
    expect(detectShellInjection('hello $(whoami)')).toBe(true);
  });

  test('detects ampersand backgrounding', () => {
    expect(detectShellInjection('sleep 10 & exit')).toBe(true);
  });

  test('returns false for empty string', () => {
    expect(detectShellInjection('')).toBe(false);
  });
});

describe('validateRunnerInput', () => {
  test('accepts clean string', () => {
    expect(validateRunnerInput('hello world')).toEqual({ valid: true });
  });

  test('rejects null', () => {
    const result = validateRunnerInput(null);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('required');
  });

  test('rejects undefined', () => {
    const result = validateRunnerInput(undefined);
    expect(result.valid).toBe(false);
  });

  test('rejects non-string', () => {
    const result = validateRunnerInput(42);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('string');
  });

  test('rejects NUL bytes', () => {
    const result = validateRunnerInput('hello\x00world');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('NUL');
  });

  test('rejects shell injection by default', () => {
    const result = validateRunnerInput('hello; whoami');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('shell');
  });

  test('allows shell injection when disabled', () => {
    const result = validateRunnerInput('hello; whoami', { checkShellInjection: false });
    expect(result.valid).toBe(true);
  });

  test('allows NUL bytes when disabled', () => {
    const result = validateRunnerInput('hello\x00world', { checkNUL: false });
    expect(result.valid).toBe(true);
  });
});
