import { describe, it, expect, beforeEach } from 'bun:test';
import { resolveCallerAuthority, requireAuthority, type AuthorityResolver } from '../shield-middleware';

describe('requireAuthority', () => {
  it('allows a caller with sufficient level', () => {
    expect(() => requireAuthority('L6', 'L3')).not.toThrow();
    expect(() => requireAuthority('L5', 'L5')).not.toThrow();
    expect(() => requireAuthority('L4', 'L3')).not.toThrow();
    expect(() => requireAuthority('L2', 'L1')).not.toThrow();
  });

  it('rejects a caller with insufficient level', () => {
    expect(() => requireAuthority('L1', 'L6')).toThrow(/INSUFFICIENT_AUTHORITY/i);
    expect(() => requireAuthority('L2', 'L6')).toThrow(/INSUFFICIENT_AUTHORITY/i);
    expect(() => requireAuthority('L3', 'L5')).toThrow(/INSUFFICIENT_AUTHORITY/i);
    expect(() => requireAuthority('L5', 'L6')).toThrow(/INSUFFICIENT_AUTHORITY/i);
  });

  it('error includes required and actual level', () => {
    try {
      requireAuthority('L2', 'L6');
    } catch (e: any) {
      expect(e.code).toBe('INSUFFICIENT_AUTHORITY');
      expect(e.message).toMatch(/L2/i);
      expect(e.message).toMatch(/L6/i);
    }
  });
});

describe('resolveCallerAuthority', () => {
  const testResolver: AuthorityResolver = (callerId: string) => {
    const map: Record<string, string> = {
      'founder-1': 'L6',
      'admin': 'L5',
      'dept-head-1': 'L3',
      'worker-1': 'L2',
      'guest-1': 'L1',
      'unknown': 'L1',
    };
    return (map[callerId] || 'L1') as any;
  };

  it('resolves known callers to their authority level', () => {
    expect(resolveCallerAuthority('founder-1', testResolver)).toBe('L6');
    expect(resolveCallerAuthority('admin', testResolver)).toBe('L5');
    expect(resolveCallerAuthority('worker-1', testResolver)).toBe('L2');
  });

  it('resolves unknown callers to L1', () => {
    expect(resolveCallerAuthority('nobody', testResolver)).toBe('L1');
  });
});
