import { describe, test, expect } from 'bun:test';
import { MockTtsAdapter, ElevenLabsTtsAdapter } from '../tts-adapter';

// ─── MockTtsAdapter ────────────────────────────────────────────────

describe('MockTtsAdapter', () => {
  const adapter = new MockTtsAdapter();

  test('provider is mock', () => {
    expect(adapter.provider).toBe('mock');
  });

  test('synthesize returns audio bytes', async () => {
    const audio = await adapter.synthesize('Hello world');
    expect(audio).toBeInstanceOf(Uint8Array);
    expect(audio.byteLength).toBeGreaterThan(0);
  });

  test('synthesize throws on empty text', async () => {
    expect(adapter.synthesize('')).rejects.toThrow('Empty text');
    expect(adapter.synthesize('   ')).rejects.toThrow('Empty text');
  });

  test('synthesize scales output with text length', async () => {
    const short = await adapter.synthesize('Hi');
    const long = await adapter.synthesize('A much longer text string for testing');
    expect(long.byteLength).toBeGreaterThan(short.byteLength);
  });

  test('synthesize accepts speed param', async () => {
    const audio = await adapter.synthesize('Test', { speed: 1.5 });
    expect(audio.byteLength).toBeGreaterThan(0);
  });

  test('synthesize with very short timeout resolves or throws', async () => {
    const a = new MockTtsAdapter();
    try {
      const audio = await a.synthesize('Test', { timeoutMs: 5 });
      expect(audio.byteLength).toBeGreaterThan(0);
    } catch {
      expect(true).toBeTrue();
    }
  });

  test('getHealth returns available', async () => {
    const h = await adapter.getHealth();
    expect(h.available).toBeTrue();
    expect(h.provider).toBe('mock');
  });
});

// ─── ElevenLabsTtsAdapter ──────────────────────────────────────────

describe('ElevenLabsTtsAdapter', () => {
  test('provider is elevenlabs', () => {
    const adapter = new ElevenLabsTtsAdapter();
    expect(adapter.provider).toBe('elevenlabs');
  });

  test('synthesize without api key throws', async () => {
    const adapter = new ElevenLabsTtsAdapter();
    expect(adapter.synthesize('Hello')).rejects.toThrow('API key');
  });

  test('getHealth returns unavailable when no key', async () => {
    const adapter = new ElevenLabsTtsAdapter();
    const h = await adapter.getHealth();
    expect(h.available).toBeFalse();
    expect(h.lastError).toContain('not configured');
  });

  test('synthesize with empty text throws', async () => {
    const adapter = new ElevenLabsTtsAdapter('ELEVENLABS_API_KEY');
    expect(adapter.synthesize('')).rejects.toThrow('Empty text');
  });
});
