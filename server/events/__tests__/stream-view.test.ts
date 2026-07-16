import { describe, it, expect } from 'bun:test';
import { formatEvent } from '../stream-view';

describe('formatEvent (Streaming Event Protocol UI)', () => {
  it('formats start event with label and empty payload', () => {
    const f = formatEvent({ id: '1', kind: 'agent_start', agentId: 'ceo', ts: 0, payload: {} });
    expect(f.label).toBe('START');
    expect(f.agent).toBe('ceo');
    expect(f.payload).toBe('');
  });

  it('summarizes payload keys', () => {
    const f = formatEvent({ id: '1', kind: 'tool_call', agentId: 'x', ts: 0, payload: { tool: 'search', q: 'ai' } });
    expect(f.payload).toMatch(/tool="search"/);
    expect(f.payload).toMatch(/q="ai"/);
  });

  it('maps all kinds to labels', () => {
    for (const kind of ['agent_start', 'agent_done', 'tool_call', 'tool_result', 'checkpoint', 'error'] as const) {
      const f = formatEvent({ id: '1', kind, agentId: 'a', ts: 0, payload: {} });
      expect(f.label).not.toBe('');
    }
  });
});
