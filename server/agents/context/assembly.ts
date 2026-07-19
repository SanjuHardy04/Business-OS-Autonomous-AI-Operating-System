export interface ContextMessage {
  role: 'user' | 'assistant' | 'system' | 'tool_result';
  content: string;
  timestamp?: string;
}

function defaultTokenizer(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export class ContextAssembler {
  private maxTokensVal: number;
  private tokenizer: (text: string) => number;

  constructor(config?: { maxTokens?: number; tokenizer?: (text: string) => number }) {
    this.maxTokensVal = config?.maxTokens ?? 128_000;
    this.tokenizer = config?.tokenizer ?? defaultTokenizer;
  }

  get maxTokens(): number {
    return this.maxTokensVal;
  }

  assemble(messages: Array<{ role: string; content: string }>): {
    messages: Array<{ role: string; content: string }>;
    truncated: boolean;
    totalTokens: number;
  } {
    const valid = messages.filter(m => m.content.trim().length > 0);
    const counted = valid.map(m => ({ message: m, tokens: this.tokenizer(m.content) }));

    const selected: typeof counted = [];
    let total = 0;
    for (let i = counted.length - 1; i >= 0; i--) {
      if (total + counted[i].tokens <= this.maxTokensVal) {
        selected.unshift(counted[i]);
        total += counted[i].tokens;
      }
    }

    return {
      messages: selected.map(s => ({ role: s.message.role, content: s.message.content })),
      truncated: selected.length < counted.length,
      totalTokens: total,
    };
  }

  assembleWithSystem(
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string,
  ): {
    messages: Array<{ role: string; content: string }>;
    systemPrompt: string;
    truncated: boolean;
    totalTokens: number;
  } {
    const result = this.assemble(messages);
    return {
      messages: result.messages,
      systemPrompt,
      truncated: result.truncated,
      totalTokens: result.totalTokens,
    };
  }
}
