import { describe, test, expect, afterEach } from 'bun:test';
import { tagResult, filterSandboxedResults, enforceResultTag } from '../sandbox-data';
import { SandboxViolationError } from '../sandbox-types';
import type { ToolResult } from '../../types';

function makeResult(overrides?: Partial<ToolResult>): ToolResult {
  return {
    toolCallId: 'tc_test',
    name: 'test_tool',
    result: 'hello',
    duration: 10,
    ...overrides,
  };
}

describe('tagResult', () => {
  test('adds sandboxTag to result', () => {
    const r = makeResult();
    const tagged = tagResult(r, 'agent-a');
    expect(tagged.sandboxTag).toBe('agent-a');
    expect(tagged.name).toBe('test_tool');
    expect(tagged.result).toBe('hello');
  });

  test('does not mutate original result', () => {
    const r = makeResult();
    const tagged = tagResult(r, 'agent-a');
    expect((r as any).sandboxTag).toBeUndefined();
    expect(tagged.sandboxTag).toBe('agent-a');
  });
});

describe('filterSandboxedResults', () => {
  test('keeps results matching agentId', () => {
    const r1 = tagResult(makeResult({ toolCallId: '1', name: 'tool_a' }), 'agent-a');
    const filtered = filterSandboxedResults([r1], 'agent-a');
    expect(filtered).toHaveLength(1);
  });

  test('removes results with mismatched agentId', () => {
    const r1 = tagResult(makeResult({ toolCallId: '1', name: 'tool_a' }), 'agent-a');
    const filtered = filterSandboxedResults([r1], 'agent-b');
    expect(filtered).toHaveLength(0);
  });

  test('keeps untagged results', () => {
    const r1 = makeResult({ toolCallId: '1', name: 'tool_a' });
    const filtered = filterSandboxedResults([r1], 'agent-a');
    expect(filtered).toHaveLength(1);
  });

  test('filters correctly with mixed tagged and untagged', () => {
    const r1 = tagResult(makeResult({ toolCallId: '1', name: 'tool_a' }), 'agent-a');
    const r2 = makeResult({ toolCallId: '2', name: 'tool_b' });
    const r3 = tagResult(makeResult({ toolCallId: '3', name: 'tool_c' }), 'agent-b');
    const filtered = filterSandboxedResults([r1, r2, r3], 'agent-a');
    expect(filtered).toHaveLength(2);
    expect(filtered[0].toolCallId).toBe('1');
    expect(filtered[1].toolCallId).toBe('2');
  });
});

describe('enforceResultTag', () => {
  test('passes through matching tag', () => {
    const r = tagResult(makeResult(), 'agent-a');
    const result = enforceResultTag(r, 'agent-a');
    expect(result.name).toBe('test_tool');
  });

  test('passes through untagged result', () => {
    const r = makeResult();
    const result = enforceResultTag(r, 'agent-a');
    expect(result.name).toBe('test_tool');
  });

  test('throws on mismatched tag', () => {
    const r = tagResult(makeResult(), 'agent-a');
    expect(() => enforceResultTag(r, 'agent-b')).toThrow(SandboxViolationError);
  });
});
