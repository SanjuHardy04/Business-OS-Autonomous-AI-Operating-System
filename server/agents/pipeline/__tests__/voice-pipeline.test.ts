import { describe, test, expect, vi, beforeEach, afterEach } from 'bun:test';
import {
  createVoiceSession, canTransition,
  DEFAULT_VOICE_PIPELINE_CONFIG, VALID_STATUS_TRANSITIONS,
  type VoicePipelineConfig, type VoiceSession,
  type SttAdapter, type TtsAdapter, type SttHealth, type TtsHealth,
} from '../voice-types';

// ─── Mock Adapters ─────────────────────────────────────────────────

function createMockSttAdapter(delayMs = 5): SttAdapter {
  let callCount = 0;
  return {
    provider: 'mock',
    transcribe: vi.fn(async (audio: Uint8Array) => {
      callCount++;
      await new Promise(r => setTimeout(r, delayMs));
      if (audio.byteLength === 0) {
        throw new Error('Empty audio chunk');
      }
      if (audio.byteLength > 100000) {
        return 'Long audio transcription...';
      }
      return `Transcript for call ${callCount}`;
    }),
    getHealth: vi.fn(async (): Promise<SttHealth> => ({
      provider: 'mock', available: true, latencyMs: 1, lastError: null,
    })),
  };
}

function createMockTtsAdapter(delayMs = 5): TtsAdapter {
  let callCount = 0;
  return {
    provider: 'mock',
    synthesize: vi.fn(async (text: string) => {
      callCount++;
      await new Promise(r => setTimeout(r, delayMs));
      if (!text || text.trim().length === 0) {
        throw new Error('Empty text');
      }
      if (text.length > 1000) {
        return new Uint8Array(5000);
      }
      return new Uint8Array(text.length * 10);
    }),
    getHealth: vi.fn(async (): Promise<TtsHealth> => ({
      provider: 'mock', available: true, latencyMs: 1, lastError: null,
    })),
  };
}

function createFailingSttAdapter(): SttAdapter {
  return {
    provider: 'mock',
    transcribe: vi.fn(async () => { throw new Error('STT service unavailable'); }),
    getHealth: vi.fn(async (): Promise<SttHealth> => ({
      provider: 'mock', available: false, latencyMs: 999, lastError: 'STT service unavailable',
    })),
  };
}

function createFailingTtsAdapter(): TtsAdapter {
  return {
    provider: 'mock',
    synthesize: vi.fn(async () => { throw new Error('TTS service unavailable'); }),
    getHealth: vi.fn(async (): Promise<TtsHealth> => ({
      provider: 'mock', available: false, latencyMs: 999, lastError: 'TTS service unavailable',
    })),
  };
}

const { VoicePipelineEngine } = await import('../voice-pipeline');

// ─── Helpers ───────────────────────────────────────────────────────

function smallAudio(): Uint8Array {
  return new Uint8Array(256);
}

function largeAudio(): Uint8Array {
  return new Uint8Array(200000);
}

function emptyAudio(): Uint8Array {
  return new Uint8Array(0);
}

// Type helper to avoid dynamic import issues
type PipelineEngine = Awaited<ReturnType<typeof importAsyncEngine>>;
async function importAsyncEngine() {
  const { VoicePipelineEngine: V } = await import('../voice-pipeline');
  return V;
}
async function createEngine(cfg?: Partial<VoicePipelineConfig>, stt?: SttAdapter, tts?: TtsAdapter) {
  const Engine = await importAsyncEngine();
  return new Engine(cfg, stt, tts);
}

// ─── Status Transition Tests ───────────────────────────────────────

describe('Status transitions', () => {

  test('idle can transition to listening', () => {
    expect(canTransition('idle', 'listening')).toBeTrue();
  });

  test('idle cannot transition to speaking', () => {
    expect(canTransition('idle', 'speaking')).toBeFalse();
  });

  test('listening can go back to idle (VAD silence)', () => {
    expect(canTransition('listening', 'idle')).toBeTrue();
  });

  test('transcribing can go to processing', () => {
    expect(canTransition('transcribing', 'processing')).toBeTrue();
  });

  test('speaking goes to done then idle for reset', () => {
    expect(canTransition('speaking', 'done')).toBeTrue();
    expect(canTransition('done', 'idle')).toBeTrue();
  });

  test('any state can go to error', () => {
    for (const state of Object.keys(VALID_STATUS_TRANSITIONS) as Array<keyof typeof VALID_STATUS_TRANSITIONS>) {
      if (state !== 'error') {
        expect(canTransition(state, 'error')).toBeTrue();
      }
    }
  });

  test('error can only go to idle', () => {
    expect(canTransition('error', 'idle')).toBeTrue();
    expect(canTransition('error', 'listening')).toBeFalse();
    expect(canTransition('error', 'speaking')).toBeFalse();
    expect(canTransition('error', 'done')).toBeFalse();
  });

  test('done can only go to idle', () => {
    expect(canTransition('done', 'idle')).toBeTrue();
    expect(canTransition('done', 'listening')).toBeFalse();
    expect(canTransition('done', 'speaking')).toBeFalse();
  });

  test('unknown from state returns false', () => {
    expect(canTransition('idle' as any, 'nonexistent' as any)).toBeFalse();
  });
});

// ─── Session Lifecycle Tests ───────────────────────────────────────

describe('Session lifecycle', () => {
  let engine: any;

  beforeEach(() => {
    engine = new VoicePipelineEngine();
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('createSession returns a session with idle status', () => {
    const session = engine.createSession('agent-1');
    expect(session.id).toMatch(/^vs_/);
    expect(session.agentId).toBe('agent-1');
    expect(session.status).toBe('idle');
    expect(session.config).toEqual(DEFAULT_VOICE_PIPELINE_CONFIG);
  });

  test('createSession accepts custom config', () => {
    const session = engine.createSession('agent-2', { sampleRate: 44100, enableInterimResults: true });
    expect(session.config.sampleRate).toBe(44100);
    expect(session.config.enableInterimResults).toBeTrue();
    expect(session.config.stt.provider).toBe('mock');
  });

  test('listSessions returns all sessions', () => {
    const s1 = engine.createSession('agent-1');
    const s2 = engine.createSession('agent-2');
    const all = engine.listSessions();
    expect(all.length).toBe(2);
    expect(all.find(s => s.id === s1.id)).toBeDefined();
    expect(all.find(s => s.id === s2.id)).toBeDefined();
  });

  test('getSession returns specific session', () => {
    const s1 = engine.createSession('agent-1');
    engine.createSession('agent-2');
    const got = engine.getSession(s1.id);
    expect(got?.id).toBe(s1.id);
  });

  test('getSession returns undefined for nonexistent session', () => {
    expect(engine.getSession('no-such-session')).toBeUndefined();
  });

  test('destroySession removes a session', () => {
    const s = engine.createSession('agent-1');
    expect(engine.getSession(s.id)).toBeDefined();
    engine.destroySession(s.id);
    expect(engine.getSession(s.id)).toBeUndefined();
  });

  test('destroySession on nonexistent session does not throw', () => {
    engine.destroySession('ghost');
    expect(true).toBeTrue();
  });

  test('shutdown clears all sessions', () => {
    engine.createSession('a');
    engine.createSession('b');
    engine.shutdown();
    expect(engine.listSessions().length).toBe(0);
  });

  test('createSession enforces max concurrent sessions', () => {
    const cfg: Partial<VoicePipelineConfig> = { maxConcurrentSessions: 2 };
    const eng = new VoicePipelineEngine(cfg);
    eng.createSession('a');
    eng.createSession('b');
    expect(() => eng.createSession('c')).toThrow(/max.*session/i);
    eng.shutdown();
  });
});

// ─── Status Transitions via Engine ─────────────────────────────────

describe('Engine status management', () => {
  let engine: any;

  beforeEach(() => {
    engine = new VoicePipelineEngine();
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('transitionStatus moves through valid states', () => {
    const s = engine.createSession('agent');
    expect(s.status).toBe('idle');
    expect(engine.transitionStatus(s.id, 'listening')).toBeTrue();
    expect(engine.getSession(s.id)?.status).toBe('listening');
    expect(engine.transitionStatus(s.id, 'idle')).toBeTrue();
  });

  test('transitionStatus rejects invalid transitions', () => {
    const s = engine.createSession('agent');
    expect(engine.transitionStatus(s.id, 'speaking')).toBeFalse();
    expect(engine.getSession(s.id)?.status).toBe('idle');
  });

  test('transitionStatus on nonexistent session returns false', () => {
    expect(engine.transitionStatus('ghost', 'listening')).toBeFalse();
  });

  test('error state resets to idle', () => {
    const s = engine.createSession('agent');
    engine.transitionStatus(s.id, 'listening');
    engine.transitionStatus(s.id, 'error');
    expect(engine.getSession(s.id)?.status).toBe('error');
    engine.transitionStatus(s.id, 'idle');
    expect(engine.getSession(s.id)?.status).toBe('idle');
  });
});

// ─── Audio Processing Tests ────────────────────────────────────────

describe('Audio processing', () => {
  let engine: any;
  let stt: ReturnType<typeof createMockSttAdapter>;
  let tts: ReturnType<typeof createMockTtsAdapter>;

  beforeEach(() => {
    stt = createMockSttAdapter();
    tts = createMockTtsAdapter();
    engine = new VoicePipelineEngine(undefined, stt, tts);
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('ingestAudio transcribes and runs pipeline successfully', async () => {
    const s = engine.createSession('agent');
    const result = await engine.ingestAudio(s.id, smallAudio());
    expect(result).toBeString();
    expect(result!.length).toBeGreaterThan(0);
    expect(stt.transcribe).toHaveBeenCalled();
  });

  test('ingestAudio on nonexistent session returns null', async () => {
    const result = await engine.ingestAudio('ghost', smallAudio());
    expect(result).toBeNull();
  });

  test('ingestAudio with empty audio returns error', async () => {
    const s = engine.createSession('agent');
    const result = await engine.ingestAudio(s.id, emptyAudio());
    expect(result).toBeString();
    expect(result).toContain('error');
  });

  test('synthesizeSpeech produces audio bytes', async () => {
    const s = engine.createSession('agent');
    const audio = await engine.synthesizeSpeech(s.id, 'Hello world');
    expect(audio).toBeInstanceOf(Uint8Array);
    expect(audio.byteLength).toBeGreaterThan(0);
    expect(tts.synthesize).toHaveBeenCalledWith('Hello world', expect.any(Object));
  });

  test('synthesizeSpeech on nonexistent session throws', async () => {
    expect(engine.synthesizeSpeech('ghost', 'test')).rejects.toThrow();
  });

  test('synthesizeSpeech with empty text returns empty buffer', async () => {
    const s = engine.createSession('agent');
    const audio = await engine.synthesizeSpeech(s.id, '');
    expect(audio.byteLength).toBe(0);
  });

  test('runPipeline processes audio end-to-end', async () => {
    const s = engine.createSession('agent');
    const result = await engine.runPipeline(s.id, smallAudio());
    expect(result.sessionId).toBe(s.id);
    expect(result.status).toBe('idle');
    expect(result.transcript).toBeString();
    expect(result.audioOutput).toBeInstanceOf(Uint8Array);
    expect(result.audioOutput!.byteLength).toBeGreaterThan(0);
    expect(result.sttDurationMs).toBeGreaterThanOrEqual(0);
    expect(result.agentDurationMs).toBeGreaterThanOrEqual(0);
    expect(result.ttsDurationMs).toBeGreaterThanOrEqual(0);
    expect(result.totalDurationMs).toBeGreaterThan(0);
    expect(result.error).toBeNull();
  });

  test('runPipeline on nonexistent session returns error result', async () => {
    const result = await engine.runPipeline('ghost', smallAudio());
    expect(result.error).toBeString();
    expect(result.status).toBe('error');
  });

  test('runPipeline counts errors on STT failure', async () => {
    const badStt = createFailingSttAdapter();
    const eng = new VoicePipelineEngine(undefined, badStt, tts);
    const s = eng.createSession('agent');
    const result = await eng.runPipeline(s.id, smallAudio());
    expect(result.error).toContain('STT');
    expect(eng.getSession(s.id)?.errorCount).toBe(1);
    eng.shutdown();
  });

  test('runPipeline handles TTS failure gracefully', async () => {
    const badTts = createFailingTtsAdapter();
    const eng = new VoicePipelineEngine(undefined, stt, badTts);
    const s = eng.createSession('agent');
    const result = await eng.runPipeline(s.id, smallAudio());
    expect(result.error).toBeNull();
    expect(result.audioOutput).toBeNull();
    eng.shutdown();
  });

  test('runPipeline with large audio chunk succeeds', async () => {
    const s = engine.createSession('agent');
    const result = await engine.runPipeline(s.id, largeAudio());
    expect(result.status).toBe('idle');
    expect(result.transcript).toBeString();
    expect(result.audioOutput).toBeInstanceOf(Uint8Array);
  });

  test('runPipeline times out config stt timeout expires', async () => {
    const slowStt = createMockSttAdapter(500);
    const eng = new VoicePipelineEngine(
      { stt: { provider: 'mock', timeoutMs: 50 } },
      slowStt, tts,
    );
    const s = eng.createSession('agent');
    const result = await eng.runPipeline(s.id, smallAudio());
    expect(result.error).toContain('timeout');
    eng.shutdown();
  });
});

// ─── Timeout Tests ─────────────────────────────────────────────────

describe('Session timeouts', () => {
  let engine: any;

  beforeEach(() => {
    engine = new VoicePipelineEngine();
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('activityTimeout abandons stale sessions', async () => {
    const eng = new VoicePipelineEngine({ activityTimeoutMs: 10 });
    eng.createSession('agent');
    await new Promise(r => setTimeout(r, 30));
    eng.kickStaleSessions();
    expect(eng.listSessions().length).toBe(0);
    eng.shutdown();
  });

  test('maxSessionDuration abandons long-lived sessions', async () => {
    const eng = new VoicePipelineEngine({ maxSessionDurationMs: 10 });
    eng.createSession('agent');
    await new Promise(r => setTimeout(r, 30));
    eng.kickStaleSessions();
    expect(eng.listSessions().length).toBe(0);
    eng.shutdown();
  });

  test('active sessions are not kicked', () => {
    const eng = new VoicePipelineEngine({ activityTimeoutMs: 10000 });
    const now = Date.now();
    eng.createSession('agent');
    // simulate recent activity by using a fresh timestamp
    const s = eng.getSession(eng.listSessions()[0].id)!;
    s.lastActivityAt = now;
    eng.kickStaleSessions();
    expect(eng.listSessions().length).toBe(1);
    eng.shutdown();
  });
});

// ─── Adapter Health Tests ──────────────────────────────────────────

describe('Adapter health', () => {
  let engine: any;
  let stt: ReturnType<typeof createMockSttAdapter>;
  let tts: ReturnType<typeof createMockTtsAdapter>;

  beforeEach(() => {
    stt = createMockSttAdapter();
    tts = createMockTtsAdapter();
    engine = new VoicePipelineEngine(undefined, stt, tts);
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('health returns session count and adapter status', async () => {
    engine.createSession('a');
    engine.createSession('b');
    const h = await engine.health();
    expect(h.sessions).toBe(2);
    expect(h.stt.available).toBeTrue();
    expect(h.tts.available).toBeTrue();
  });

  test('health detects failing adapters', async () => {
    const badStt = createFailingSttAdapter();
    const eng = new VoicePipelineEngine(undefined, badStt, tts);
    const h = await eng.health();
    expect(h.stt.available).toBeFalse();
    expect(h.stt.lastError).toContain('unavailable');
    eng.shutdown();
  });
});

// ─── Concurrency Tests ─────────────────────────────────────────────

describe('Concurrency', () => {
  let engine: any;
  let stt: ReturnType<typeof createMockSttAdapter>;
  let tts: ReturnType<typeof createMockTtsAdapter>;

  beforeEach(() => {
    stt = createMockSttAdapter(10);
    tts = createMockTtsAdapter(10);
    engine = new VoicePipelineEngine({ maxConcurrentSessions: 5 }, stt, tts);
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('multiple sessions can process audio concurrently', async () => {
    const s1 = engine.createSession('agent-1');
    const s2 = engine.createSession('agent-2');
    const [r1, r2] = await Promise.all([
      engine.runPipeline(s1.id, smallAudio()),
      engine.runPipeline(s2.id, smallAudio()),
    ]);
    expect(r1.status).toBe('idle');
    expect(r2.status).toBe('idle');
    expect(r1.sessionId).not.toBe(r2.sessionId);
  });

  test('session limit is enforced at creation time', () => {
    const eng = new VoicePipelineEngine({ maxConcurrentSessions: 1 });
    eng.createSession('a');
    expect(() => eng.createSession('b')).toThrow();
    eng.shutdown();
  });
});

// ─── Edge Case Tests ───────────────────────────────────────────────

describe('Edge cases', () => {
  let engine: any;
  let stt: ReturnType<typeof createMockSttAdapter>;
  let tts: ReturnType<typeof createMockTtsAdapter>;

  beforeEach(() => {
    stt = createMockSttAdapter();
    tts = createMockTtsAdapter();
    engine = new VoicePipelineEngine(undefined, stt, tts);
  });

  afterEach(() => {
    engine.shutdown();
  });

  test('createSession with extremely long agentId', () => {
    const longId = 'a'.repeat(10000);
    const s = engine.createSession(longId);
    expect(s.agentId).toBe(longId);
  });

  test('ingestAudio with zero sessions returns null', async () => {
    const result = await engine.ingestAudio('nonexistent', smallAudio());
    expect(result).toBeNull();
  });

  test('runPipeline after session destroyed returns error', async () => {
    const s = engine.createSession('agent');
    engine.destroySession(s.id);
    const result = await engine.runPipeline(s.id, smallAudio());
    expect(result.error).toBeString();
  });

  test('double destroySession is safe', () => {
    const s = engine.createSession('agent');
    engine.destroySession(s.id);
    engine.destroySession(s.id);
    expect(true).toBeTrue();
  });

  test('health with zero sessions and no adapters', async () => {
    const eng = new VoicePipelineEngine();
    const h = await eng.health();
    expect(h.sessions).toBe(0);
    expect(h.stt.available).toBeTrue();
    expect(h.tts.available).toBeTrue();
    eng.shutdown();
  });

  test('shutdown is idempotent', () => {
    engine.shutdown();
    engine.shutdown();
    expect(true).toBeTrue();
  });
});
