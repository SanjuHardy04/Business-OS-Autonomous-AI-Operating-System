export const FT_JOB_STATUSES = ['pending', 'preparing', 'running', 'evaluating', 'completed', 'failed', 'cancelled'] as const;
export type FtJobStatus = typeof FT_JOB_STATUSES[number];

export const FT_PROVIDERS = ['openai', 'anthropic', 'local'] as const;
export type FtProvider = typeof FT_PROVIDERS[number];

export const FT_METHODS = ['lora', 'qlora', 'full'] as const;
export type FtMethod = typeof FT_METHODS[number];

export interface FtTrainingExample {
  input: string;
  output: string;
  system?: string;
}

export interface FtJobConfig {
  provider: FtProvider;
  model: string;
  method: FtMethod;
  trainingData: FtTrainingExample[];
  validationData?: FtTrainingExample[];
  hyperparameters?: {
    epochs?: number;
    learningRate?: number;
    batchSize?: number;
    loraR?: number;
    loraAlpha?: number;
    loraDropout?: number;
    warmupSteps?: number;
    weightDecay?: number;
  };
  targetModel?: string;
  description?: string;
}

export interface FtJob {
  id: string;
  agentId?: string;
  status: FtJobStatus;
  config: FtJobConfig;
  progress: number;
  error?: string;
  metrics?: FtJobMetrics;
  deployedModel?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface FtJobMetrics {
  trainLoss?: number;
  valLoss?: number;
  accuracy?: number;
  evalScore?: number;
  totalTokens?: number;
  durationMs?: number;
  cost?: number;
}

export interface FtProviderResult {
  success: boolean;
  modelId?: string;
  metrics?: FtJobMetrics;
  error?: string;
}

export interface FtStore {
  create(job: FtJob): Promise<FtJob>;
  get(id: string): Promise<FtJob | undefined>;
  list(filter?: { status?: FtJobStatus; agentId?: string }): Promise<FtJob[]>;
  update(id: string, changes: Partial<FtJob>): Promise<FtJob | undefined>;
  delete(id: string): Promise<boolean>;
}
