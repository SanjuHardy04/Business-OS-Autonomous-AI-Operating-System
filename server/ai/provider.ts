export interface AIResponse {
  content: string;
  model: string;
  usage: { input: number; output: number };
}

export interface AIProvider {
  name: string;
  generate(prompt: string, system?: string, model?: string): Promise<AIResponse>;
}
