import { describe, test, expect } from 'bun:test';
import { ContextAssembler } from '../assembly';

function makeMsg(role: 'user' | 'assistant' | 'system' | 'tool_result', content: string) {
  return { role, content };
}

describe('ContextAssembler', () => {
  test('assembles messages within token limit', () => {
    const assembler = new ContextAssembler({ maxTokens: 100 });
    const msgs = [
      makeMsg('user', 'Hello'),
      makeMsg('assistant', 'Hi there!'),
    ];
    const result = assembler.assemble(msgs);
    expect(result.messages).toHaveLength(2);
    expect(result.truncated).toBe(false);
  });

  test('truncates when over token limit', () => {
    const assembler = new ContextAssembler({ maxTokens: 10 });
    const msgs = [
      makeMsg('user', 'Short'),
      makeMsg('assistant', 'A very long response that exceeds the token budget'),
    ];
    const result = assembler.assemble(msgs);
    expect(result.messages).toHaveLength(1);
    expect(result.truncated).toBe(true);
  });

  test('returns empty for no messages and no system prompt', () => {
    const assembler = new ContextAssembler();
    const result = assembler.assemble([]);
    expect(result.messages).toHaveLength(0);
    expect(result.totalTokens).toBe(0);
  });

  test('filters empty content messages', () => {
    const assembler = new ContextAssembler();
    const msgs = [
      makeMsg('user', ''),
      makeMsg('user', '   '),
      makeMsg('user', 'valid'),
    ];
    const result = assembler.assemble(msgs);
    expect(result.messages).toHaveLength(1);
  });

  test('assembleWithSystem includes system prompt in result', () => {
    const assembler = new ContextAssembler({ maxTokens: 1000 });
    const msgs = [makeMsg('user', 'Hello')];
    const result = assembler.assembleWithSystem(msgs, 'You are a helpful assistant.');
    expect(result.systemPrompt).toBe('You are a helpful assistant.');
    expect(result.messages).toHaveLength(1);
  });

  test('custom tokenizer affects budget', () => {
    const tokenizer = (text: string) => text.length;
    const assembler = new ContextAssembler({ maxTokens: 5, tokenizer });
    const msgs = [makeMsg('user', 'Hi'), makeMsg('assistant', 'Hello')];
    const result = assembler.assemble(msgs);
    expect(result.messages.length).toBeLessThan(2);
  });

  test('maxTokens getter', () => {
    const assembler = new ContextAssembler({ maxTokens: 50000 });
    expect(assembler.maxTokens).toBe(50000);
  });
});
