import { z } from 'zod';
import {
  createVoiceSession, canTransition,
  DEFAULT_VOICE_PIPELINE_CONFIG, VoicePipelineConfigSchema,
  type VoicePipelineConfig, type VoiceSession,
  type VoicePipelineStatus,
  type SttAdapter, type TtsAdapter,
  type SttHealth, type TtsHealth,
  type PipelineResult,
} from './voice-types';

type VoicePipelineConfigInput = z.input<typeof VoicePipelineConfigSchema>;

import { MockSttAdapter } from './stt-adapter';
import { MockTtsAdapter } from './tts-adapter';

let sessionCounter = 0;

export class VoicePipelineEngine {
  private sessions = new Map<string, VoiceSession>();
  private config: VoicePipelineConfig;
  private stt: SttAdapter;
  private tts: TtsAdapter;
  private destroyed = false;

  constructor(config?: VoicePipelineConfigInput, stt?: SttAdapter, tts?: TtsAdapter) {
    this.config = VoicePipelineConfigSchema.parse(config ?? {}) as VoicePipelineConfig;
    this.stt = stt ?? new MockSttAdapter();
    this.tts = tts ?? new MockTtsAdapter();
  }

  createSession(agentId: string, config?: Partial<VoicePipelineConfig>): VoiceSession {
    if (this.destroyed) {
      throw new Error('Pipeline engine is shut down');
    }
    if (this.sessions.size >= this.config.maxConcurrentSessions) {
      throw new Error(
        `Max concurrent sessions (${this.config.maxConcurrentSessions}) reached`
      );
    }
    const id = `vs_${++sessionCounter}_${Date.now()}`;
    const merged = config ? { ...this.config, ...config } : this.config;
    const session = createVoiceSession(id, agentId, merged);
    this.sessions.set(id, session);
    return session;
  }

  getSession(sessionId: string): VoiceSession | undefined {
    return this.sessions.get(sessionId);
  }

  listSessions(): VoiceSession[] {
    return Array.from(this.sessions.values());
  }

  destroySession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  transitionStatus(sessionId: string, to: VoicePipelineStatus): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    if (!canTransition(session.status, to)) return false;
    session.status = to;
    session.updatedAt = Date.now();
    return true;
  }

  async ingestAudio(sessionId: string, chunk: Uint8Array): Promise<string | null> {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    if (chunk.byteLength === 0) {
      session.errorCount++;
      return '[error: empty audio chunk]';
    }

    try {
      session.status = 'transcribing';
      session.updatedAt = Date.now();
      session.lastActivityAt = Date.now();

      const transcript = await this.stt.transcribe(chunk, {
        language: this.config.stt.language,
        model: this.config.stt.model,
        timeoutMs: this.config.stt.timeoutMs,
      });

      session.transcriptHistory.push({
        text: transcript,
        timestamp: Date.now(),
        isFinal: true,
      });

      session.status = 'idle';
      session.updatedAt = Date.now();
      return transcript;
    } catch (err) {
      session.errorCount++;
      session.status = 'error';
      session.updatedAt = Date.now();
      return `[error: ${err instanceof Error ? err.message : 'STT failed'}]`;
    }
  }

  async synthesizeSpeech(sessionId: string, text: string): Promise<Uint8Array> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    if (!text || text.trim().length === 0) {
      return new Uint8Array(0);
    }

    session.status = 'synthesizing';
    session.updatedAt = Date.now();
    session.lastActivityAt = Date.now();

    try {
      const audio = await this.tts.synthesize(text, {
        voice: this.config.tts.voice,
        speed: this.config.tts.speed,
        timeoutMs: this.config.tts.timeoutMs,
      });

      session.synthesisHistory.push({
        text,
        timestamp: Date.now(),
        audioSize: audio.byteLength,
      });

      session.status = 'idle';
      session.updatedAt = Date.now();
      return audio;
    } catch (err) {
      session.errorCount++;
      session.status = 'error';
      session.updatedAt = Date.now();
      throw err;
    }
  }

  async runPipeline(sessionId: string, audio: Uint8Array): Promise<PipelineResult> {
    const start = Date.now();

    const session = this.sessions.get(sessionId);
    if (!session) {
      return {
        sessionId, status: 'error',
        transcript: '', audioOutput: null,
        totalDurationMs: Date.now() - start,
        sttDurationMs: 0, agentDurationMs: 0, ttsDurationMs: 0,
        error: `Session not found: ${sessionId}`,
      };
    }

    const processAgent = async (input: string): Promise<string> => {
      return `Agent processed: ${input}`;
    };

    let transcript: string;
    let agentResponse: string;
    let audioOutput: Uint8Array | null = null;

    const sttStart = Date.now();
    try {
      this.transitionStatus(sessionId, 'transcribing');
      const timeout = AbortSignal.timeout(this.config.stt.timeoutMs);
      transcript = await Promise.race([
        this.stt.transcribe(audio, {
          language: this.config.stt.language,
          model: this.config.stt.model,
          timeoutMs: this.config.stt.timeoutMs,
        }),
        new Promise<never>((_, reject) => {
          timeout.onabort = () => reject(new Error('STT timeout'));
        }),
      ]);
    } catch (err) {
      session.errorCount++;
      this.transitionStatus(sessionId, 'error');
      return {
        sessionId, status: 'error',
        transcript: '', audioOutput: null,
        totalDurationMs: Date.now() - start,
        sttDurationMs: Date.now() - sttStart,
        agentDurationMs: 0, ttsDurationMs: 0,
        error: `STT failed: ${err instanceof Error ? err.message : 'unknown'}`,
      };
    }
    const sttEnd = Date.now();

    session.transcriptHistory.push({
      text: transcript, timestamp: Date.now(), isFinal: true,
    });

    const agentStart = Date.now();
    try {
      this.transitionStatus(sessionId, 'processing');
      agentResponse = await processAgent(transcript);
    } catch (err) {
      session.errorCount++;
      this.transitionStatus(sessionId, 'error');
      return {
        sessionId, status: 'error',
        transcript, audioOutput: null,
        totalDurationMs: Date.now() - start,
        sttDurationMs: sttEnd - sttStart,
        agentDurationMs: Date.now() - agentStart,
        ttsDurationMs: 0,
        error: `Agent failed: ${err instanceof Error ? err.message : 'unknown'}`,
      };
    }
    const agentEnd = Date.now();

    const ttsStart = Date.now();
    try {
      this.transitionStatus(sessionId, 'synthesizing');
      audioOutput = await this.tts.synthesize(agentResponse, {
        voice: this.config.tts.voice,
        speed: this.config.tts.speed,
        timeoutMs: this.config.tts.timeoutMs,
      });

      session.synthesisHistory.push({
        text: agentResponse, timestamp: Date.now(),
        audioSize: audioOutput.byteLength,
      });
    } catch {
      session.errorCount++;
      audioOutput = null;
    }
    const ttsEnd = Date.now();

    this.transitionStatus(sessionId, 'idle');

    return {
      sessionId,
      status: 'idle',
      transcript,
      audioOutput,
      totalDurationMs: ttsEnd - start,
      sttDurationMs: sttEnd - sttStart,
      agentDurationMs: agentEnd - agentStart,
      ttsDurationMs: ttsEnd - ttsStart,
      error: null,
    };
  }

  kickStaleSessions(): void {
    if (this.destroyed) return;
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      const age = now - session.createdAt;
      const idle = now - session.lastActivityAt;
      if (age > this.config.maxSessionDurationMs || idle > this.config.activityTimeoutMs) {
        this.sessions.delete(id);
      }
    }
  }

  async health(): Promise<{ sessions: number; stt: SttHealth; tts: TtsHealth }> {
    let sttHealth: SttHealth;
    let ttsHealth: TtsHealth;
    try {
      sttHealth = await this.stt.getHealth();
    } catch {
      sttHealth = { provider: this.stt.provider, available: false, latencyMs: -1, lastError: 'Health check failed' };
    }
    try {
      ttsHealth = await this.tts.getHealth();
    } catch {
      ttsHealth = { provider: this.tts.provider, available: false, latencyMs: -1, lastError: 'Health check failed' };
    }
    return { sessions: this.sessions.size, stt: sttHealth, tts: ttsHealth };
  }

  shutdown(): void {
    this.destroyed = true;
    this.sessions.clear();
  }
}
