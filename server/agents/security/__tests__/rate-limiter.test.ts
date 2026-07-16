import { describe, it, expect } from 'bun:test';
import { RateLimiter } from '../rate-limiter';

describe('RateLimiter', () => {
  describe('construct', () => {
    it('creates with default config (60/min)', () => {
      const rl = new RateLimiter();
      const result = rl.allow('agent-1');
      expect(result.allowed).toBe(true);
      expect(result.limit).toBe(60);
      expect(result.remaining).toBe(59);
    });

    it('accepts custom default config', () => {
      const rl = new RateLimiter({ maxRequests: 10, windowMs: 10000 });
      const r = rl.allow('agent-1');
      expect(r.limit).toBe(10);
      expect(r.remaining).toBe(9);
    });
  });

  describe('allow', () => {
    it('allows calls up to the limit', () => {
      const rl = new RateLimiter({ maxRequests: 3, windowMs: 60000 });
      expect(rl.allow('agent-1').allowed).toBe(true);
      expect(rl.allow('agent-1').remaining).toBe(1);
      expect(rl.allow('agent-1').allowed).toBe(true);
      expect(rl.allow('agent-1').allowed).toBe(false);
      expect(rl.allow('agent-1').remaining).toBe(0);
    });

    it('returns resetAt in the future when blocked', () => {
      const rl = new RateLimiter({ maxRequests: 1, windowMs: 60000 });
      rl.allow('agent-1');
      const r = rl.allow('agent-1');
      expect(r.allowed).toBe(false);
      expect(r.resetAt).toBeGreaterThan(Date.now());
    });

    it('tracks different agents independently', () => {
      const rl = new RateLimiter({ maxRequests: 2, windowMs: 60000 });
      rl.allow('agent-1');
      rl.allow('agent-1');
      expect(rl.allow('agent-2').allowed).toBe(true);
      expect(rl.allow('agent-1').allowed).toBe(false);
    });
  });

  describe('check (read-only)', () => {
    it('does not consume a slot', () => {
      const rl = new RateLimiter({ maxRequests: 2, windowMs: 60000 });
      rl.allow('agent-1');
      const c1 = rl.check('agent-1');
      const c2 = rl.check('agent-1');
      expect(c1.remaining).toBe(1);
      expect(c2.remaining).toBe(1);
      expect(c1.resetAt).toBe(c2.resetAt);
    });
  });

  describe('getRemaining / getResetTime', () => {
    it('returns correct remaining count', () => {
      const rl = new RateLimiter({ maxRequests: 3, windowMs: 60000 });
      expect(rl.getRemaining('agent-1')).toBe(3);
      rl.allow('agent-1');
      expect(rl.getRemaining('agent-1')).toBe(2);
    });

    it('getResetTime returns a future timestamp', () => {
      const rl = new RateLimiter({ maxRequests: 1, windowMs: 60000 });
      rl.allow('agent-1');
      expect(rl.getResetTime('agent-1')).toBeGreaterThan(Date.now() - 1000);
    });
  });

  describe('setLimit / removeLimit', () => {
    it('setLimit overrides per-agent config', () => {
      const rl = new RateLimiter({ maxRequests: 100, windowMs: 60000 });
      rl.setLimit('agent-1', { maxRequests: 3, windowMs: 60000 });
      expect(rl.allow('agent-1').allowed).toBe(true);
      expect(rl.allow('agent-1').allowed).toBe(true);
      expect(rl.allow('agent-1').allowed).toBe(true);
      expect(rl.allow('agent-1').allowed).toBe(false);
    });

    it('removeLimit resets to default', () => {
      const rl = new RateLimiter({ maxRequests: 100, windowMs: 60000 });
      rl.setLimit('agent-1', { maxRequests: 3, windowMs: 60000 });
      rl.allow('agent-1');
      rl.allow('agent-1');
      rl.allow('agent-1');
      expect(rl.allow('agent-1').allowed).toBe(false);
      rl.removeLimit('agent-1');
      expect(rl.allow('agent-1').allowed).toBe(true);
    });
  });

  describe('reset', () => {
    it('clears timestamps for an agent', () => {
      const rl = new RateLimiter({ maxRequests: 2, windowMs: 60000 });
      rl.allow('agent-1');
      rl.allow('agent-1');
      expect(rl.allow('agent-1').allowed).toBe(false);
      rl.reset('agent-1');
      expect(rl.allow('agent-1').allowed).toBe(true);
    });
  });

  describe('groups', () => {
    it('createGroup creates an empty or populated group', () => {
      const rl = new RateLimiter({ maxRequests: 5, windowMs: 60000 });
      rl.createGroup('research-team');
      expect(rl.getGroupMembers('research-team')).toEqual([]);
      rl.createGroup('dev-team', ['agent-1', 'agent-2']);
      expect(rl.getGroupMembers('dev-team')).toEqual(['agent-1', 'agent-2']);
    });

    it('agents in a group share rate limit', () => {
      const rl = new RateLimiter({ maxRequests: 3, windowMs: 60000 });
      rl.createGroup('research-team', ['alice', 'bob']);
      expect(rl.allow('alice').allowed).toBe(true);
      expect(rl.allow('bob').allowed).toBe(true);
      expect(rl.allow('alice').allowed).toBe(true);
      expect(rl.allow('bob').allowed).toBe(false);
      expect(rl.allow('alice').allowed).toBe(false);
    });

    it('addToGroup / removeFromGroup', () => {
      const rl = new RateLimiter({ maxRequests: 2, windowMs: 60000 });
      rl.createGroup('team');
      expect(rl.addToGroup('team', 'alice')).toBe(true);
      expect(rl.addToGroup('team', 'bob')).toBe(true);
      expect(rl.getGroupMembers('team')).toContain('alice');
      expect(rl.removeFromGroup('team', 'alice')).toBe(true);
      expect(rl.getGroupMembers('team')).not.toContain('alice');
    });

    it('addToGroup returns false for nonexistent group', () => {
      const rl = new RateLimiter();
      expect(rl.addToGroup('nonexistent', 'alice')).toBe(false);
    });

    it('getGroupIds returns groups an agent belongs to', () => {
      const rl = new RateLimiter();
      rl.createGroup('a', ['x']);
      rl.createGroup('b', ['x', 'y']);
      rl.createGroup('c', ['z']);
      const ids = rl.getGroupIds('x');
      expect(ids).toContain('a');
      expect(ids).toContain('b');
      expect(ids).not.toContain('c');
    });

    it('deleteGroup removes the group', () => {
      const rl = new RateLimiter();
      rl.createGroup('team', ['alice']);
      expect(rl.getGroupMembers('team')).toHaveLength(1);
      expect(rl.deleteGroup('team')).toBe(true);
      expect(rl.getGroupMembers('team')).toEqual([]);
    });
  });

  describe('pruneAll', () => {
    it('prunes expired entries', () => {
      const rl = new RateLimiter({ maxRequests: 5, windowMs: -1 });
      rl.allow('agent-1');
      rl.allow('agent-2');
      const pruned = rl.pruneAll();
      expect(pruned).toBeGreaterThanOrEqual(2);
      expect(rl.getStats().activeAgents).toBe(0);
    });
  });

  describe('clearAll', () => {
    it('resets everything', () => {
      const rl = new RateLimiter();
      rl.allow('agent-1');
      rl.createGroup('team', ['agent-1']);
      rl.clearAll();
      const s = rl.getStats();
      expect(s.activeAgents).toBe(0);
      expect(s.groups).toBe(0);
      expect(s.totalRequestsTracked).toBe(0);
    });
  });

  describe('getStats / getAgentTimestamps', () => {
    it('getStats returns correct summary', () => {
      const rl = new RateLimiter({ maxRequests: 10, windowMs: 10000 });
      rl.allow('agent-1');
      rl.allow('agent-2');
      rl.createGroup('team', ['agent-1']);
      const s = rl.getStats();
      expect(s.activeAgents).toBe(2);
      expect(s.groups).toBe(1);
      expect(s.totalRequestsTracked).toBe(2);
      expect(s.defaultConfig.maxRequests).toBe(10);
    });

    it('getAgentTimestamps returns count without consuming', () => {
      const rl = new RateLimiter({ maxRequests: 3, windowMs: 60000 });
      rl.allow('agent-1');
      expect(rl.getAgentTimestamps('agent-1')).toBe(1);
      expect(rl.getAgentTimestamps('agent-1')).toBe(1);
      expect(rl.getRemaining('agent-1')).toBe(2);
    });
  });

  describe('edge cases', () => {
    it('handles many rapid calls', () => {
      const rl = new RateLimiter({ maxRequests: 1000, windowMs: 60000 });
      for (let i = 0; i < 1000; i++) {
        expect(rl.allow('agent-1').allowed).toBe(true);
      }
      expect(rl.allow('agent-1').allowed).toBe(false);
    });

    it('handles unknown agent IDs gracefully', () => {
      const rl = new RateLimiter();
      expect(rl.getRemaining('unknown')).toBe(60);
      expect(rl.check('unknown').allowed).toBe(true);
    });

    it('sliding window allows new calls after window passes', () => {
      const rl = new RateLimiter({ maxRequests: 1, windowMs: 50000 });
      rl.allow('agent-1');
      expect(rl.allow('agent-1').allowed).toBe(false);
      const timestamps = (rl as any).agents.get('agent-1');
      timestamps[0] = Date.now() - 60000;
      rl.pruneAll();
      expect(rl.allow('agent-1').allowed).toBe(true);
    });
  });
});
