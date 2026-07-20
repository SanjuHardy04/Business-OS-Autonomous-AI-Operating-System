import { describe, test, expect, beforeEach } from 'bun:test';
import { CircuitBreaker } from '../circuit-breaker';
import type { CircuitState } from '../circuit-breaker';

describe('CircuitBreaker', () => {
  let cb: CircuitBreaker;

  beforeEach(() => {
    cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 5000, halfOpenMaxCalls: 1 });
  });

  describe('initial state', () => {
    test('starts CLOSED', () => {
      expect(cb.getState()).toBe('CLOSED');
    });

    test('stats show initial values', () => {
      const stats = cb.getStats();
      expect(stats.state).toBe('CLOSED');
      expect(stats.failures).toBe(0);
      expect(stats.lastFailureTime).toBe(0);
    });
  });

  describe('CLOSED -> OPEN transition', () => {
    test('opens after failureThreshold consecutive failures', async () => {
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }
      expect(cb.getState()).toBe('OPEN');
    });

    test('resets failure count on success', async () => {
      let callCount = 0;
      const fn = async () => {
        callCount++;
        if (callCount <= 2) throw new Error('fail');
        return 'ok';
      };

      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      expect(cb.getState()).toBe('CLOSED');
    });
  });

  describe('OPEN state', () => {
    test('rejects calls when OPEN', async () => {
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      expect(cb.getState()).toBe('OPEN');
      expect(cb.call(async () => 'should not run')).rejects.toThrow('Circuit breaker is OPEN');
    });

    test('transitions to HALF_OPEN after reset timeout and allows probe call', async () => {
      const fastCb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 1, halfOpenMaxCalls: 1 });
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await fastCb.call(fn); } catch {}
      }

      expect(fastCb.getState()).toBe('OPEN');

      await new Promise(r => setTimeout(r, 5));

      const result = await fastCb.call(async () => 'probe-ok');
      expect(result).toBe('probe-ok');
      expect(fastCb.getState()).toBe('CLOSED');
    });
  });

  describe('HALF_OPEN state transitions', () => {
    test('transitions to CLOSED on success', async () => {
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 0, halfOpenMaxCalls: 1 });
      const fn2 = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn2); } catch {}
      }

      await cb.call(async () => 'ok');
      expect(cb.getState()).toBe('CLOSED');
    });

    test('transitions to OPEN on failure in HALF_OPEN', async () => {
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 0, halfOpenMaxCalls: 1 });
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      try { await cb.call(async () => { throw new Error('half-open fail'); }); } catch {}
      expect(cb.getState()).toBe('OPEN');
    });
  });

  describe('reset', () => {
    test('resets to CLOSED with zero failures', async () => {
      const fn = async () => { throw new Error('fail'); };
      for (let i = 0; i < 3; i++) {
        try { await cb.call(fn); } catch {}
      }

      cb.reset();
      const stats = cb.getStats();
      expect(stats.state).toBe('CLOSED');
      expect(stats.failures).toBe(0);
    });
  });

  describe('successful calls', () => {
    test('returns the function result on success', async () => {
      const result = await cb.call(async () => 'hello');
      expect(result).toBe('hello');
    });

    test('forwards the error on failure', async () => {
      const fn = async () => { throw new Error('boom'); };
      try {
        await cb.call(fn);
      } catch (err: any) {
        expect(err.message).toBe('boom');
      }
    });
  });
});
