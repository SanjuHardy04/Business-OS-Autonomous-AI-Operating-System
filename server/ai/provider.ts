import type { TaskType } from './token-budgets';

export interface GenerateOptions {
  taskType?: TaskType;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  agentId?: string;
  actionType?: string;
}

export interface AIResponse {
  content: string;
  model: string;
  usage: { input: number; output: number };
  truncated?: boolean;
  cacheCreatedInput?: number;
  cacheReadInput?: number;
}

export interface AIProvider {
  name: string;
  generate(prompt: string, system?: string, model?: string, options?: GenerateOptions): Promise<AIResponse>;
}
