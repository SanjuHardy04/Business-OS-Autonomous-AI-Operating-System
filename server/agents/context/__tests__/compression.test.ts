import { describe, test, expect } from 'bun:test';
import { ContextCompressor } from '../compression';

function makeMsg(role: 'user' | 'assistant' | 'system' | 'tool_result', content: string) {
  return { role, content };
}

describe('ContextCompressor', () => {
  test('compress keeps all messages within limit', () => {
    const compressor = new ContextCompressor({ maxTokens: 1000 });
    const msgs = [makeMsg('user', 'short'), makeMsg('assistant', 'reply')];
    const result = compressor.compress(msgs);
    expect(result.messages).toHaveLength(2);
    expect(result.originalTokens).toBeGreaterThan(0);
    expect(result.compressionRatio).toBe(0);
  });

  test('compress truncates messages over limit', () => {
    const compressor = new ContextCompressor({ maxTokens: 10 });
    const msgs = [makeMsg('user', 'Hi'), makeMsg('assistant', 'A very long response that exceeds budget')];
    const result = compressor.compress(msgs);
    expect(result.messages.length).toBeLessThanOrEqual(2);
    expect(result.compressionRatio).toBeGreaterThan(0);
  });

  test('compress handles empty messages', () => {
    const compressor = new ContextCompressor();
    const result = compressor.compress([]);
    expect(result.messages).toHaveLength(0);
    expect(result.originalTokens).toBe(0);
    expect(result.compressionRatio).toBe(0);
  });

  test('compress truncates individual message when needed', () => {
    const compressor = new ContextCompressor({ maxTokens: 5 });
    const msgs = [makeMsg('user', 'A'.repeat(100))];
    const result = compressor.compress(msgs);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].content.length).toBeLessThan(100);
    expect(result.compressionRatio).toBeGreaterThan(0);
  });

  test('summarize merges messages by role', () => {
    const compressor = new ContextCompressor({ maxTokens: 1000 });
    const msgs = [
      makeMsg('user', 'first user msg'),
      makeMsg('user', 'second user msg'),
      makeMsg('assistant', 'only assistant msg'),
    ];
    const result = compressor.summarize(msgs);
    expect(result).toHaveLength(2);
  });

  test('summarize truncates long content', () => {
    const compressor = new ContextCompressor({ maxTokens: 500 });
    const msgs = [
      makeMsg('user', 'x'.repeat(600)),
      makeMsg('user', 'y'.repeat(600)),
    ];
    const result = compressor.summarize(msgs);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0].content.length).toBeLessThan(1200);
  });

  test('custom tokenizer works', () => {
    const tokenizer = (text: string) => text.length;
    const compressor = new ContextCompressor({ maxTokens: 5, tokenizer });
    const msgs = [makeMsg('user', 'Hello'), makeMsg('assistant', 'World')];
    const result = compressor.compress(msgs);
    expect(result.messages.length).toBeLessThanOrEqual(2);
  });
});
