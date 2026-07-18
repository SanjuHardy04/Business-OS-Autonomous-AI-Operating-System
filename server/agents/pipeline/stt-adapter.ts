import type { SttAdapter, SttHealth } from './voice-types';

export class MockSttAdapter implements SttAdapter {
  readonly provider = 'mock';
  private callCount = 0;

  async transcribe(audio: Uint8Array, opts?: { language?: string; model?: string; timeoutMs?: number }): Promise<string> {
    this.callCount++;
    if (audio.byteLength === 0) {
      throw new Error('Empty audio chunk');
    }
    if (opts?.timeoutMs && opts.timeoutMs < 50) {
      await new Promise(resolve => setTimeout(resolve, opts.timeoutMs + 10));
    }
    await new Promise(r => setTimeout(r, 1));
    return `Transcript for call ${this.callCount}`;
  }

  async getHealth(): Promise<SttHealth> {
    return { provider: 'mock', available: true, latencyMs: 1, lastError: null };
  }
}

export class WhisperSttAdapter implements SttAdapter {
  readonly provider = 'whisper';

  constructor(private apiKeyRef?: string) {}

  async transcribe(audio: Uint8Array, opts?: { language?: string; model?: string; timeoutMs?: number }): Promise<string> {
    if (audio.byteLength === 0) throw new Error('Empty audio');
    const apiKey = this.apiKeyRef ? process.env[this.apiKeyRef] : null;
    if (!apiKey) throw new Error('OpenAI API key not configured');

    const controller = new AbortController();
    const timer = opts?.timeoutMs ? setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;

    try {
      const blob = new Blob([audio], { type: 'audio/wav' });
      const form = new FormData();
      form.append('file', blob, 'audio.wav');
      form.append('model', opts?.model ?? 'whisper-1');
      if (opts?.language) form.append('language', opts.language);

      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Whisper API error ${res.status}: ${body}`);
      }

      const data = await res.json() as { text: string };
      return data.text;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async getHealth(): Promise<SttHealth> {
    try {
      const apiKey = this.apiKeyRef ? process.env[this.apiKeyRef] : null;
      if (!apiKey) {
        return { provider: 'whisper', available: false, latencyMs: -1, lastError: 'API key not configured' };
      }
      return { provider: 'whisper', available: true, latencyMs: 0, lastError: null };
    } catch {
      return { provider: 'whisper', available: false, latencyMs: -1, lastError: 'Health check failed' };
    }
  }
}
