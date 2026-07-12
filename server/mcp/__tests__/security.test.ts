import { describe, test, expect } from 'bun:test';
import {
  isBlockedToolName, matchesBlockedPattern, isBlockedCapability,
  hasPathTraversal, validateToolArgs,
  BLOCKED_TOOL_PATTERNS, BLOCKED_TOOL_NAMES, BLOCKED_CAPABILITIES,
} from '../security';

describe('MCP Security', () => {
  describe('isBlockedToolName', () => {
    test('blocks exact match names', () => {
      expect(isBlockedToolName('eval')).toBe(true);
      expect(isBlockedToolName('exec')).toBe(true);
      expect(isBlockedToolName('bash')).toBe(true);
      expect(isBlockedToolName('sh')).toBe(true);
    });

    test('blocks prefix-matched names', () => {
      expect(isBlockedToolName('exec_command')).toBe(true);
      expect(isBlockedToolName('bash_wrapper')).toBe(true);
    });

    test('blocks suffix-matched names', () => {
      expect(isBlockedToolName('run_bash')).toBe(true);
      expect(isBlockedToolName('safe_exec')).toBe(true);
    });

    test('allows safe tool names', () => {
      expect(isBlockedToolName('calculator')).toBe(false);
      expect(isBlockedToolName('search')).toBe(false);
      expect(isBlockedToolName('weather')).toBe(false);
      expect(isBlockedToolName('executor')).toBe(false);
    });

    test('is case-insensitive', () => {
      expect(isBlockedToolName('EVAL')).toBe(true);
      expect(isBlockedToolName('Bash')).toBe(true);
    });

    test('allows empty string', () => {
      expect(isBlockedToolName('')).toBe(false);
    });
  });

  describe('matchesBlockedPattern', () => {
    test('returns pattern name on match', () => {
      const result = matchesBlockedPattern('python_repl_eval');
      expect(result).toBe('python_repl');
    });

    test('matches shell_exec', () => {
      expect(matchesBlockedPattern('shell_exec_wrapper')).toBe('shell_exec');
    });

    test('matches file_write', () => {
      expect(matchesBlockedPattern('file_write_data')).toBe('file_write');
    });

    test('returns null for safe names', () => {
      expect(matchesBlockedPattern('read_file')).toBeNull();
      expect(matchesBlockedPattern('search_web')).toBeNull();
    });

    test('all patterns exist in BLOCKED_TOOL_PATTERNS', () => {
      expect(BLOCKED_TOOL_PATTERNS).toContain('file_write');
      expect(BLOCKED_TOOL_PATTERNS).toContain('credential_read');
      expect(BLOCKED_TOOL_PATTERNS.length).toBeGreaterThanOrEqual(19);
    });
  });

  describe('isBlockedCapability', () => {
    test('blocks dangerous capabilities', () => {
      expect(isBlockedCapability('dangerous_code_execution')).toBe(true);
      expect(isBlockedCapability('filesystem_write_without_approval')).toBe(true);
      expect(isBlockedCapability('network_egress_without_policy')).toBe(true);
    });

    test('allows safe capabilities', () => {
      expect(isBlockedCapability('file_read')).toBe(false);
      expect(isBlockedCapability('network_requests')).toBe(false);
    });

    test('BLOCKED_CAPABILITIES has all entries', () => {
      expect(BLOCKED_CAPABILITIES).toHaveLength(3);
    });
  });

  describe('hasPathTraversal', () => {
    test('detects parent directory traversal', () => {
      expect(hasPathTraversal('../etc/passwd')).toBe(true);
      expect(hasPathTraversal('../../../etc')).toBe(true);
    });

    test('detects Windows traversal', () => {
      expect(hasPathTraversal('..\\..\\windows')).toBe(true);
    });

    test('detects absolute paths', () => {
      expect(hasPathTraversal('/etc/passwd')).toBe(true);
      expect(hasPathTraversal('C:\\Windows')).toBe(true);
    });

    test('detects null bytes', () => {
      expect(hasPathTraversal('file.php\0.txt')).toBe(true);
      expect(hasPathTraversal('file.php%00.txt')).toBe(true);
    });

    test('detects standalone dotdot', () => {
      expect(hasPathTraversal('..')).toBe(true);
    });

    test('returns false for safe paths', () => {
      expect(hasPathTraversal('safe/path')).toBe(false);
      expect(hasPathTraversal('filename.txt')).toBe(false);
      expect(hasPathTraversal('')).toBe(false);
    });

    test('returns false for non-string input', () => {
      expect(hasPathTraversal(123)).toBe(false);
      expect(hasPathTraversal(null)).toBe(false);
      expect(hasPathTraversal(undefined)).toBe(false);
    });
  });

  describe('validateToolArgs', () => {
    test('detects path traversal in command arg', () => {
      const result = validateToolArgs({ command: '../exploit' });
      expect(result).toBe("Path traversal detected in argument 'command'");
    });

    test('detects path traversal in filePath arg', () => {
      const result = validateToolArgs({ filePath: '/etc/passwd' });
      expect(result).toBe("Path traversal detected in argument 'filePath'");
    });

    test('returns null for safe args', () => {
      expect(validateToolArgs({ command: 'ls' })).toBeNull();
      expect(validateToolArgs({ path: 'safe.txt' })).toBeNull();
    });

    test('returns null for empty args', () => {
      expect(validateToolArgs({})).toBeNull();
    });

    test('checks all blocked keys by default', () => {
      const blockedKeys = ['command', 'code', 'script', 'cmd', 'expression', 'filePath', 'path', 'filename'];
      for (const key of blockedKeys) {
        const result = validateToolArgs({ [key]: '../../etc' });
        expect(result).toBe(`Path traversal detected in argument '${key}'`);
      }
    });

    test('uses custom blocked keys when provided', () => {
      const result = validateToolArgs({ customKey: '..\\..' }, ['customKey']);
      expect(result).toBe("Path traversal detected in argument 'customKey'");
    });
  });
});
