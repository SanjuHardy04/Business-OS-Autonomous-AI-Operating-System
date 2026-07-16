import { describe, test, expect } from 'bun:test';

import {
  redact,
  redactAll,
  detectSecrets,
  redactWithResult,
  RedactOptions,
  getDefaultPatterns,
} from '../redact';

describe('redact — API key patterns', () => {
  test('redacts Anthropic API key (sk-ant-*)', () => {
    const input = 'My key is sk-ant-0123456789abcdef0123456789abcdef012345 and keep going';
    const result = redact(input);
    expect(result).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(result).not.toContain('sk-ant-0');
  });

  test('redacts Anthropic project key (sk-proj-*)', () => {
    const input = 'Project key: sk-proj-9876543210fedcba9876543210fedcba9876543210fedcba';
    const result = redact(input);
    expect(result).toContain('[REDACTED_ANTHROPIC_PROJECT_KEY]');
    expect(result).not.toContain('sk-proj-');
  });

  test('redacts NVIDIA API key (nvapi-*)', () => {
    const input = 'NV key: nvapi-0123456789abcdef0123456789abcdef01234567';
    const result = redact(input);
    expect(result).toContain('[REDACTED_NVIDIA_KEY]');
    expect(result).not.toContain('nvapi-');
  });

  test('redacts GitHub PAT (ghp_*)', () => {
    const input = 'Token: ghp_abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnop';
    const result = redact(input);
    expect(result).toContain('[REDACTED_GITHUB_KEY]');
    expect(result).not.toContain('ghp_');
  });

  test('redacts GitHub fine-grained PAT (github_pat_*)', () => {
    const input = 'Fine PAT: github_pat_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const result = redact(input);
    expect(result).toContain('[REDACTED_GITHUB_KEY]');
    expect(result).not.toContain('github_pat_');
  });

  test('redacts OpenAI API key (sk-* not ant/proj)', () => {
    const input = 'OpenAI key: sk-abcdefghijklmnopqrstuvwxyz123456';
    const result = redact(input);
    expect(result).toContain('[REDACTED_OPENAI_KEY]');
    expect(result).not.toContain('sk-abcdefg');
  });
});

describe('redact — JWT', () => {
  test('redacts JWT token (eyJ prefix)', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNqPnd9iyw3R9Ziy9iqMfzLRdOo8uKzFkUzGywE';
    const input = `Token: ${jwt}`;
    const result = redact(input);
    expect(result).toContain('[REDACTED_JWT]');
    expect(result).not.toContain('eyJhbG');
  });

  test('does not redact short base64 strings starting with eyJ', () => {
    const input = 'eyJzdWIiOiIxMjM0NTY3ODkwIn0';
    const result = redact(input);
    expect(result).toBe(input);
  });
});

describe('redact — private key blocks', () => {
  test('redacts RSA private key block', () => {
    const input = `Here is my key:
-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA0OcVFGl9M5yWzFz7kKz6vZ8J0oFn5z4h
-----END RSA PRIVATE KEY-----
End of key.`;
    const result = redact(input);
    expect(result).toContain('[REDACTED_RSA_KEY]');
    expect(result).not.toContain('-----BEGIN RSA PRIVATE KEY-----');
  });

  test('redacts OpenSSH private key block', () => {
    const input = `SSH key:
-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAABFwAAAAdzc2gtcn
-----END OPENSSH PRIVATE KEY-----`;
    const result = redact(input);
    expect(result).toContain('[REDACTED_SSH_KEY]');
    expect(result).not.toContain('-----BEGIN OPENSSH PRIVATE KEY-----');
  });

  test('redacts generic private key block', () => {
    const input = `Generic:
-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg
-----END PRIVATE KEY-----`;
    const result = redact(input);
    expect(result).toContain('[REDACTED_PRIVATE_KEY]');
    expect(result).not.toContain('-----BEGIN PRIVATE KEY-----');
  });
});

describe('redact — Bearer tokens and auth', () => {
  test('redacts Bearer token', () => {
    const input = 'Authorization: Bearer randomtoken12345678901234567890';
    const result = redact(input);
    expect(result).toContain('[REDACTED_BEARER_TOKEN]');
    expect(result).not.toContain('randomtoken');
  });

  test('redacts basic auth in URL', () => {
    const input = 'https://admin:supersecret123@api.example.com/data';
    const result = redact(input);
    expect(result).toContain('[REDACTED_CREDENTIAL]@api.example.com/data');
    expect(result).not.toContain('admin:supersecret123');
  });
});

describe('redact — edge cases', () => {
  test('returns empty string unchanged', () => {
    expect(redact('')).toBe('');
  });

  test('returns non-string input unchanged', () => {
    expect(redact(null as any)).toBe(null as any);
    expect(redact(undefined as any)).toBe(undefined as any);
  });

  test('preserves text with no secrets', () => {
    const input = 'Hello, this is a normal string with no secrets.';
    expect(redact(input)).toBe(input);
  });

  test('handles unicode text around secrets', () => {
    const input = '🔑 密钥 sk-ant-0123456789abcdef0123456789abcdef012345 已保存';
    const result = redact(input);
    expect(result).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(result).toContain('🔑');
    expect(result).toContain('密钥');
    expect(result).toContain('已保存');
  });

  test('skips already-redacted text', () => {
    const input = 'Key was [REDACTED_ANTHROPIC_KEY] earlier';
    const result = redact(input);
    expect(result).toBe(input);
  });

  test('handles overlapping matches — longest wins', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNqPnd9iyw3R9Ziy9iqMfzLRdOo8uKzFkUzGywE';
    const input = `data=${jwt}&next=1`;
    const result = redact(input);
    expect(result).not.toContain('eyJhbG');
    expect(result).toContain('[REDACTED_JWT]');
  });
});

describe('redactAll', () => {
  test('redacts multiple strings', () => {
    const inputs = [
      'key1: sk-ant-0123456789abcdef0123456789abcdef012345',
      'key2: ghp_abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnop',
      'clean text',
    ];
    const results = redactAll(inputs);
    expect(results[0]).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(results[0]).not.toContain('sk-ant-');
    expect(results[1]).toContain('[REDACTED_GITHUB_KEY]');
    expect(results[1]).not.toContain('ghp_');
    expect(results[2]).toBe('clean text');
  });
});

describe('detectSecrets', () => {
  test('returns matches with positions', () => {
    const input = 'Key: sk-ant-0123456789abcdef0123456789abcdef012345';
    const matches = detectSecrets(input);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].pattern).toBe('ANTHROPIC_KEY');
    expect(matches[0].start).toBeGreaterThanOrEqual(0);
    expect(matches[0].end).toBeGreaterThan(matches[0].start);
  });

  test('returns empty array for clean text', () => {
    expect(detectSecrets('no secrets here')).toEqual([]);
  });

  test('returns empty array for empty string', () => {
    expect(detectSecrets('')).toEqual([]);
  });
});

describe('redactWithResult', () => {
  test('returns redacted text + match metadata', () => {
    const input = 'Key: sk-ant-0123456789abcdef0123456789abcdef012345';
    const result = redactWithResult(input);
    expect(result.text).toContain('[REDACTED_ANTHROPIC_KEY]');
    expect(result.text).not.toContain('sk-ant-');
    expect(result.redactedCount).toBe(1);
    expect(result.matches.length).toBe(1);
    expect(result.matches[0].pattern).toBe('ANTHROPIC_KEY');
  });
});

describe('custom patterns', () => {
  test('redacts custom pattern via options', () => {
    const input = 'My secret: CUSTOM_SECRET_12345';
    const result = redact(input, { patterns: [/CUSTOM_SECRET_\d+/g] });
    expect(result).toContain('[REDACTED_CUSTOM]');
    expect(result).not.toContain('CUSTOM_SECRET_12345');
  });

  test('excludes pattern from redaction', () => {
    const input = 'My key: sk-ant-0123456789abcdef0123456789abcdef012345';
    const result = redact(input, { excludePatterns: [/sk-ant-/] });
    expect(result).toBe(input);
  });
});

describe('getDefaultPatterns', () => {
  test('returns builtin patterns', () => {
    const patterns = getDefaultPatterns();
    expect(patterns.length).toBeGreaterThan(10);
    expect(patterns.map((p) => p.name)).toContain('ANTHROPIC_KEY');
    expect(patterns.map((p) => p.name)).toContain('JWT');
    expect(patterns.map((p) => p.name)).toContain('RSA_PRIVATE_KEY');
  });
});
