import { z } from 'zod';

// ─── Provider Types ───────────────────────────────────────────────

export const SttProviderSchema = z.enum(['mock', 'whisper', 'webspeech']);
export type SttProvider = z.infer<typeof SttProviderSchema>;

export const TtsProviderSchema = z.enum(['mock', 'elevenlabs', 'webspeech']);
export type TtsProvider = z.infer<typeof TtsProviderSchema>;

// ─── Audio ─────────────────────────────────────────────────────────

export const AudioFormatSchema = z.enum(['pcm16', 'wav', 'ogg', 'mp3']);
export type AudioFormat = z.infer<typeof AudioFormatSchema>;

export const AudioSegmentSchema = z.object({
  sessionId: z.string().min(1),
  data: z.instanceof(Uint8Array),
  format: AudioFormatSchema,
  sampleRate: z.number().int().positive().default(16000),
  timestamp: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative().default(0),
  isFinal: z.boolean().default(false),
  sequence: z.number().int().nonnegative(),
});
export type AudioSegment = z.infer<typeof AudioSegmentSchema>;

// ─── Pipeline Status ───────────────────────────────────────────────

export const VoicePipelineStatusSchema = z.enum([
  'idle', 'listening', 'transcribing',
  'processing', 'synthesizing', 'speaking',
  'done', 'error',
]);
export type VoicePipelineStatus = z.infer<typeof VoicePipelineStatusSchema>;

export const VALID_STATUS_TRANSITIONS: Record<VoicePipelineStatus, VoicePipelineStatus[]> = {
  idle: ['listening', 'error'],
  listening: ['transcribing', 'idle', 'error'],
  transcribing: ['processing', 'listening', 'error'],
  processing: ['synthesizing', 'listening', 'error'],
  synthesizing: ['speaking', 'listening', 'error'],
  speaking: ['listening', 'done', 'error'],
  done: ['idle', 'error'],
  error: ['idle'],
};

export function canTransition(from: VoicePipelineStatus, to: VoicePipelineStatus): boolean {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

// ─── Configs ───────────────────────────────────────────────────────

export const SttConfigSchema = z.object({
  provider: SttProviderSchema,
  apiKeyRef: z.string().optional(),
  language: z.string().default('en'),
  model: z.string().default('whisper-1'),
  timeoutMs: z.number().int().positive().default(30000),
});
export type SttConfig = z.infer<typeof SttConfigSchema>;

export const TtsConfigSchema = z.object({
  provider: TtsProviderSchema,
  apiKeyRef: z.string().optional(),
  voice: z.string().default('alloy'),
  speed: z.number().positive().default(1.0),
  timeoutMs: z.number().int().positive().default(60000),
});
export type TtsConfig = z.infer<typeof TtsConfigSchema>;

export const VoicePipelineConfigSchema = z.object({
  stt: SttConfigSchema.default({ provider: 'mock', language: 'en', model: 'whisper-1', timeoutMs: 30000 }),
  tts: TtsConfigSchema.default({ provider: 'mock', voice: 'alloy', speed: 1.0, timeoutMs: 60000 }),
  sampleRate: z.number().int().positive().default(16000),
  silenceTimeoutMs: z.number().int().positive().default(1500),
  maxSegmentDurationMs: z.number().int().positive().default(30000),
  maxSessionDurationMs: z.number().int().positive().default(600000),
  activityTimeoutMs: z.number().int().positive().default(120000),
  enableInterimResults: z.boolean().default(false),
  maxConcurrentSessions: z.number().int().positive().default(10),
});
export type VoicePipelineConfig = z.infer<typeof VoicePipelineConfigSchema>;

export function createDefaultVoicePipelineConfig(overrides?: Partial<VoicePipelineConfig>): VoicePipelineConfig {
  return VoicePipelineConfigSchema.parse(overrides ?? {}) as VoicePipelineConfig;
}

export const DEFAULT_VOICE_PIPELINE_CONFIG: VoicePipelineConfig = Object.freeze({
  stt: Object.freeze({ provider: 'mock', language: 'en', model: 'whisper-1', timeoutMs: 30000 }),
  tts: Object.freeze({ provider: 'mock', voice: 'alloy', speed: 1.0, timeoutMs: 60000 }),
  sampleRate: 16000,
  silenceTimeoutMs: 1500,
  maxSegmentDurationMs: 30000,
  maxSessionDurationMs: 600000,
  activityTimeoutMs: 120000,
  enableInterimResults: false,
  maxConcurrentSessions: 10,
}) as VoicePipelineConfig;

// ─── Session ───────────────────────────────────────────────────────

export const VoiceSessionSchema = z.object({
  id: z.string().min(1),
  agentId: z.string().min(1),
  status: VoicePipelineStatusSchema,
  config: VoicePipelineConfigSchema,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  transcriptHistory: z.array(z.object({
    text: z.string(),
    timestamp: z.number().int().nonnegative(),
    isFinal: z.boolean(),
  })).default([]),
  synthesisHistory: z.array(z.object({
    text: z.string(),
    timestamp: z.number().int().nonnegative(),
    audioSize: z.number().int().nonnegative(),
  })).default([]),
  errorCount: z.number().int().nonnegative().default(0),
  lastActivityAt: z.number().int().nonnegative(),
});
export type VoiceSession = z.infer<typeof VoiceSessionSchema>;

export function createVoiceSession(sessionId: string, agentId: string, config?: Partial<VoicePipelineConfig>): VoiceSession {
  const now = Date.now();
  return {
    id: sessionId,
    agentId,
    status: 'idle',
    config: { ...DEFAULT_VOICE_PIPELINE_CONFIG, ...config },
    createdAt: now,
    updatedAt: now,
    transcriptHistory: [],
    synthesisHistory: [],
    errorCount: 0,
    lastActivityAt: now,
  };
}

// ─── Pipeline Result ───────────────────────────────────────────────

export interface PipelineResult {
  sessionId: string;
  status: VoicePipelineStatus;
  transcript: string;
  audioOutput: Uint8Array | null;
  totalDurationMs: number;
  sttDurationMs: number;
  agentDurationMs: number;
  ttsDurationMs: number;
  error: string | null;
}

// ─── Adapter Interfaces ────────────────────────────────────────────

export interface SttHealth {
  provider: string;
  available: boolean;
  latencyMs: number;
  lastError: string | null;
}

export interface TtsHealth {
  provider: string;
  available: boolean;
  latencyMs: number;
  lastError: string | null;
}

export interface SttAdapter {
  readonly provider: string;
  transcribe(audio: Uint8Array, opts?: { language?: string; model?: string; timeoutMs?: number }): Promise<string>;
  getHealth(): Promise<SttHealth>;
}

export interface TtsAdapter {
  readonly provider: string;
  synthesize(text: string, opts?: { voice?: string; speed?: number; timeoutMs?: number }): Promise<Uint8Array>;
  getHealth(): Promise<TtsHealth>;
}

// ─── WS Message Protocol ───────────────────────────────────────────

export const VoiceWsMessageTypeSchema = z.enum([
  'audio_chunk', 'start_session', 'stop_session',
  'transcript', 'synthesis', 'session_state', 'error', 'ping', 'pong',
]);
export type VoiceWsMessageType = z.infer<typeof VoiceWsMessageTypeSchema>;

export const VoiceWsMessageSchema = z.object({
  type: VoiceWsMessageTypeSchema,
  sessionId: z.string().min(1),
  payload: z.unknown().optional(),
  timestamp: z.number().int().nonnegative().optional(),
});
export type VoiceWsMessage = z.infer<typeof VoiceWsMessageSchema>;

export interface VoiceWsAudioPayload {
  data: number[];
  format: AudioFormat;
  sampleRate?: number;
  sequence: number;
  isFinal?: boolean;
}

export interface VoiceWsSessionStatePayload {
  status: VoicePipelineStatus;
  agentId: string;
  elapsedMs: number;
  transcriptCount: number;
  errorCount: number;
}
