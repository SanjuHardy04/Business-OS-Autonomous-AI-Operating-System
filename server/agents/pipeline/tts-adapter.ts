import type { TtsAdapter, TtsHealth } from './voice-types';

export class MockTtsAdapter implements TtsAdapter {
  readonly provider = 'mock';
  private callCount = 0;

  async synthesize(text: string, opts?: { voice?: string; speed?: number; timeoutMs?: number }): Promise<Uint8Array> {
    this.callCount++;
    if (!text || text.trim().length === 0) {
      throw new Error('Empty text');
    }
    if (opts?.timeoutMs && opts.timeoutMs < 50) {
      await new Promise(resolve => setTimeout(resolve, opts.timeoutMs + 10));
    }
    await new Promise(r => setTimeout(r, 1));
    return new Uint8Array(text.length * 10);
  }

  async getHealth(): Promise<TtsHealth> {
    return { provider: 'mock', available: true, latencyMs: 1, lastError: null };
  }
}

export class ElevenLabsTtsAdapter implements TtsAdapter {
  readonly provider = 'elevenlabs';

  constructor(private apiKeyRef?: string) {}

  async synthesize(text: string, opts?: { voice?: string; speed?: number; timeoutMs?: number }): Promise<Uint8Array> {
    if (!text || text.trim().length === 0) throw new Error('Empty text');
    const apiKey = this.apiKeyRef ? process.env[this.apiKeyRef] : null;
    if (!apiKey) throw new Error('ElevenLabs API key not configured');

    const controller = new AbortController();
    const timer = opts?.timeoutMs ? setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;

    try {
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${opts?.voice ?? '21m00Tcm4TlvDq8ikWAM'}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_monolingual_v1',
            voice_settings: { stability: 0.5, similarity_boost: 0.5 },
          }),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`ElevenLabs API error ${res.status}: ${body}`);
      }

      const buffer = await res.arrayBuffer();
      return new Uint8Array(buffer);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async getHealth(): Promise<TtsHealth> {
    try {
      const apiKey = this.apiKeyRef ? process.env[this.apiKeyRef] : null;
      if (!apiKey) {
        return { provider: 'elevenlabs', available: false, latencyMs: -1, lastError: 'API key not configured' };
      }
      return { provider: 'elevenlabs', available: true, latencyMs: 0, lastError: null };
    } catch {
      return { provider: 'elevenlabs', available: false, latencyMs: -1, lastError: 'Health check failed' };
    }
  }
}
