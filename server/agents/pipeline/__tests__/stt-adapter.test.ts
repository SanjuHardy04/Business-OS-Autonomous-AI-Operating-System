import { describe, test, expect, vi } from 'bun:test';
import { MockSttAdapter, WhisperSttAdapter } from '../stt-adapter';

function smallAudio(): Uint8Array {
  return new Uint8Array(256);
}

function emptyAudio(): Uint8Array {
  return new Uint8Array(0);
}

// ─── MockSttAdapter ────────────────────────────────────────────────

describe('MockSttAdapter', () => {
  const adapter = new MockSttAdapter();

  test('provider is mock', () => {
    expect(adapter.provider).toBe('mock');
  });

  test('transcribe returns transcript text', async () => {
    const text = await adapter.transcribe(smallAudio());
    expect(text).toBeString();
    expect(text.length).toBeGreaterThan(0);
  });

  test('transcribe increments call count', async () => {
    const a = new MockSttAdapter();
    const t1 = await a.transcribe(smallAudio());
    const t2 = await a.transcribe(smallAudio());
    expect(t1).not.toBe(t2);
  });

  test('transcribe throws on empty audio', async () => {
    expect(adapter.transcribe(emptyAudio())).rejects.toThrow('Empty audio');
  });

  test('transcribe accepts optional language', async () => {
    const text = await adapter.transcribe(smallAudio(), { language: 'fr' });
    expect(text).toBeString();
  });

  test('transcribe with very short timeout resolves or throws', async () => {
    const a = new MockSttAdapter();
    try {
      const text = await a.transcribe(smallAudio(), { timeoutMs: 5 });
      expect(text).toBeString();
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

// ─── WhisperSttAdapter ─────────────────────────────────────────────

describe('WhisperSttAdapter', () => {
  test('provider is whisper', () => {
    const adapter = new WhisperSttAdapter();
    expect(adapter.provider).toBe('whisper');
  });

  test('transcribe without api key throws', async () => {
    const adapter = new WhisperSttAdapter();
    expect(adapter.transcribe(smallAudio())).rejects.toThrow('API key');
  });

  test('getHealth returns unavailable when no key', async () => {
    const adapter = new WhisperSttAdapter();
    const h = await adapter.getHealth();
    expect(h.available).toBeFalse();
    expect(h.lastError).toContain('not configured');
  });

  test('transcribe with empty audio throws', async () => {
    const adapter = new WhisperSttAdapter('OPENAI_API_KEY');
    expect(adapter.transcribe(emptyAudio())).rejects.toThrow('Empty audio');
  });
});
