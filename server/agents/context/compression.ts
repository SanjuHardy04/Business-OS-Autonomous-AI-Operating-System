function defaultTokenizer(text: string): number {
  return text.length;
}

export class ContextCompressor {
  private maxTokens: number;
  private tokenizer: (text: string) => number;

  constructor(config?: { maxTokens?: number; tokenizer?: (text: string) => number }) {
    this.maxTokens = config?.maxTokens ?? 128_000;
    this.tokenizer = config?.tokenizer ?? defaultTokenizer;
  }

  private truncateToBudget(text: string, budget: number): string {
    if (this.tokenizer(text) <= budget) return text;
    let low = 0;
    let high = text.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (this.tokenizer(text.slice(0, mid)) <= budget) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return text.slice(0, low);
  }

  compress(messages: Array<{ role: string; content: string }>): {
    messages: Array<{ role: string; content: string }>;
    originalTokens: number;
    compressedTokens: number;
    compressionRatio: number;
  } {
    if (messages.length === 0) {
      return { messages: [], originalTokens: 0, compressedTokens: 0, compressionRatio: 0 };
    }

    const originalTokens = messages.reduce((sum, m) => sum + this.tokenizer(m.content), 0);
    const result: Array<{ role: string; content: string }> = [];
    let usedTokens = 0;

    for (const msg of messages) {
      const msgTokens = this.tokenizer(msg.content);
      if (usedTokens + msgTokens <= this.maxTokens) {
        result.push(msg);
        usedTokens += msgTokens;
      } else {
        const remaining = this.maxTokens - usedTokens;
        if (remaining > 0) {
          const truncated = this.truncateToBudget(msg.content, remaining);
          if (truncated.length > 0) {
            result.push({ role: msg.role, content: truncated });
            usedTokens += this.tokenizer(truncated);
          }
        }
        break;
      }
    }

    const compressedTotal = result.reduce((sum, m) => sum + this.tokenizer(m.content), 0);
    const ratio = originalTokens > 0 ? (originalTokens - compressedTotal) / originalTokens : 0;

    return {
      messages: result,
      originalTokens,
      compressedTokens: compressedTotal,
      compressionRatio: ratio,
    };
  }

  summarize(messages: Array<{ role: string; content: string }>): Array<{ role: string; content: string }> {
    if (messages.length === 0) return [];

    const merged: Array<{ role: string; content: string }> = [];
    for (const msg of messages) {
      const last = merged[merged.length - 1];
      if (last && last.role === msg.role) {
        last.content += '\n' + msg.content;
      } else {
        merged.push({ role: msg.role, content: msg.content });
      }
    }

    return merged.map(msg => ({
      role: msg.role,
      content: this.truncateToBudget(msg.content, this.maxTokens),
    }));
  }
}
