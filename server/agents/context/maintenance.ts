import type { ContextMessage } from './assembly';

export class ContextMaintenance {
  private maxAgeMs: number;
  private maxMessages: number;
  private deduplicateEnabled: boolean;

  constructor(config?: { maxAgeMs?: number; maxMessages?: number; deduplicate?: boolean }) {
    this.maxAgeMs = config?.maxAgeMs ?? Infinity;
    this.maxMessages = config?.maxMessages ?? Infinity;
    this.deduplicateEnabled = config?.deduplicate ?? true;
  }

  pruneByAge(messages: ContextMessage[]): ContextMessage[] {
    const now = Date.now();
    return messages.filter(m => {
      if (!m.timestamp) return true;
      const age = now - new Date(m.timestamp).getTime();
      return age <= this.maxAgeMs;
    });
  }

  pruneByCount(messages: ContextMessage[]): ContextMessage[] {
    if (messages.length <= this.maxMessages) return messages;
    return messages.slice(messages.length - this.maxMessages);
  }

  deduplicate(messages: ContextMessage[]): ContextMessage[] {
    if (!this.deduplicateEnabled) return messages;
    const seen = new Set<string>();
    const result: ContextMessage[] = [];
    for (const m of messages) {
      const key = `${m.role}:${m.content}:${m.timestamp ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(m);
      }
    }
    return result;
  }

  maintain(messages: ContextMessage[]): ContextMessage[] {
    let result = this.pruneByAge(messages);
    result = this.pruneByCount(result);
    result = this.deduplicate(result);
    return result;
  }
}
