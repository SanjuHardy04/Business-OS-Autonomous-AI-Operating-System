import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { AgentDebateEngine, DebateConfigSchema, DebateResultSchema } from '../debate';

// Mock the AI router so no real LLM calls are made
vi.mock('../../../ai/router', () => ({
  generate: vi.fn(),
}));

import { generate } from '../../../ai/router';

const mockGenerate = generate as unknown as ReturnType<typeof vi.fn>;

let GEN_COUNT = 0;

function makeConfig(overrides: Partial<Parameters<typeof DebateConfigSchema.parse>[0]> = {}) {
  return DebateConfigSchema.parse({
    topic: 'Should we launch in Q3?',
    participants: [
      { agentId: 'pro', model: 'claude-opus', systemPrompt: 'You argue in favor.' },
      { agentId: 'con', model: 'gpt-4', systemPrompt: 'You argue against.' },
    ],
    judge: { agentId: 'judge', model: 'claude-sonnet' },
    ...overrides,
  });
}

describe('DebateConfigSchema', () => {
  it('defaults rounds to 2 and maxWordsPerTurn to 300', () => {
    const cfg = DebateConfigSchema.parse({
      topic: 't',
      participants: [{ agentId: 'a' }, { agentId: 'b' }],
      judge: { agentId: 'j' },
    });
    expect(cfg.rounds).toBe(2);
    expect(cfg.maxWordsPerTurn).toBe(300);
  });

  it('rejects fewer than 2 participants', () => {
    expect(() =>
      DebateConfigSchema.parse({
        topic: 't',
        participants: [{ agentId: 'a' }],
        judge: { agentId: 'j' },
      }),
    ).toThrow();
  });

  it('rejects more than 8 participants', () => {
    const parts = Array.from({ length: 9 }, (_, i) => ({ agentId: `a${i}` }));
    expect(() =>
      DebateConfigSchema.parse({ topic: 't', participants: parts, judge: { agentId: 'j' } }),
    ).toThrow();
  });

  it('clamps rounds to max 10', () => {
    expect(() =>
      DebateConfigSchema.parse({
        topic: 't',
        participants: [{ agentId: 'a' }, { agentId: 'b' }],
        judge: { agentId: 'j' },
        rounds: 11,
      }),
    ).toThrow();
  });
});

describe('AgentDebateEngine — best case', () => {
  beforeEach(() => {
    mockGenerate.mockReset();
  });
  afterEach(() => {
    mockGenerate.mockReset();
  });

  it('runs 2 rounds x 2 participants + judge and returns a valid result', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'We should launch because demand is high.' }) // pro r1
      .mockResolvedValueOnce({ content: 'Risks are too high for Q3.' }) // con r1
      .mockResolvedValueOnce({ content: 'Demand outweighs risk this quarter.' }) // pro r2
      .mockResolvedValueOnce({ content: 'Still too many unknowns.' }) // con r2
      .mockResolvedValueOnce({ content: 'WINNER: pro\nARGUMENT: We should launch because demand is high.\nRATIONALE: Strongest evidence.' }); // judge

    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());

    expect(DebateResultSchema.safeParse(result).success).toBe(true);
    expect(result.transcript.length).toBe(4); // 2 rounds * 2 participants
    expect(result.rounds).toBe(2);
    expect(result.winnerAgentId).toBe('pro');
    expect(result.scoreByAgent['pro']).toBe(1);
    expect(result.scoreByAgent['con']).toBe(0);
    expect(mockGenerate).toHaveBeenCalledTimes(5);
  });

  it('honors custom rounds count', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: 'a2' })
      .mockResolvedValueOnce({ content: 'b2' })
      .mockResolvedValueOnce({ content: 'a3' })
      .mockResolvedValueOnce({ content: 'b3' })
      .mockResolvedValueOnce({ content: 'WINNER: con\nARGUMENT: b3\nRATIONALE: better' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig({ rounds: 3 }));
    expect(result.transcript.length).toBe(6);
    expect(result.winnerAgentId).toBe('con');
  });

  it('supports more than 2 participants (multi-position)', async () => {
    const cfg = makeConfig({
      participants: [
        { agentId: 'a' },
        { agentId: 'b' },
        { agentId: 'c' },
      ],
    });
    mockGenerate
      .mockResolvedValueOnce({ content: 'pos1' })
      .mockResolvedValueOnce({ content: 'pos2' })
      .mockResolvedValueOnce({ content: 'pos3' })
      .mockResolvedValueOnce({ content: 'pos1b' })
      .mockResolvedValueOnce({ content: 'pos2b' })
      .mockResolvedValueOnce({ content: 'pos3b' })
      .mockResolvedValueOnce({ content: 'WINNER: b\nARGUMENT: pos2\nRATIONALE: best' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(cfg);
    expect(result.transcript.length).toBe(6);
    expect(result.winnerAgentId).toBe('b');
  });
});

describe('AgentDebateEngine — judge parsing edge cases', () => {
  beforeEach(() => mockGenerate.mockReset());
  afterEach(() => mockGenerate.mockReset());

  it('falls back to last speaker when judge returns no valid winner', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'pro says go' })
      .mockResolvedValueOnce({ content: 'con says no' })
      .mockResolvedValueOnce({ content: 'pro says definitely go' })
      .mockResolvedValueOnce({ content: 'con says definitely no' })
      .mockResolvedValueOnce({ content: 'I think the better case was made but I will not name an id.' }); // no WINNER

    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.winnerAgentId).toBe('con'); // last speaker
    expect(result.scoreByAgent['con']).toBe(1);
  });

  it('resolves winner by substring containment when judge mislabels id', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: 'WINNER: participant-con-something\nARGUMENT: b\nRATIONALE: matched' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.winnerAgentId).toBe('con');
  });

  it('breaks ties by participant order (first match wins)', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      // judge names both — first valid (pro) should win
      .mockResolvedValueOnce({ content: 'WINNER: pro\nWINNER: con\nARGUMENT: a\nRATIONALE: tie' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.winnerAgentId).toBe('pro');
  });
});

describe('AgentDebateEngine — worst case / resilience', () => {
  beforeEach(() => mockGenerate.mockReset());
  afterEach(() => mockGenerate.mockReset());

  it('continues when a participant errors (error string returned, not thrown)', async () => {
    mockGenerate
      .mockRejectedValueOnce(new Error('provider down')) // pro r1 fails
      .mockResolvedValueOnce({ content: 'con ok' }) // con r1 ok
      .mockResolvedValueOnce({ content: 'pro recovers' }) // pro r2 ok
      .mockResolvedValueOnce({ content: 'con again' }) // con r2 ok
      .mockResolvedValueOnce({ content: 'WINNER: con\nARGUMENT: con ok\nRATIONALE: only stable one' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.transcript.length).toBe(4);
    const proTurn = result.transcript.find(t => t.agentId === 'pro' && t.round === 1);
    expect(proTurn?.argument.startsWith('[ERROR]')).toBe(true);
    expect(result.winnerAgentId).toBe('con');
  });

  it('uses fallbackModel when primary model throws', async () => {
    mockGenerate
      .mockRejectedValueOnce(new Error('primary fail')) // pro r1, model=claude-opus
      .mockResolvedValueOnce({ content: 'pro via fallback' }) // pro r1 retry via fallback
      .mockResolvedValueOnce({ content: 'con ok' })
      .mockResolvedValueOnce({ content: 'pro r2' })
      .mockResolvedValueOnce({ content: 'con r2' })
      .mockResolvedValueOnce({ content: 'WINNER: pro\nARGUMENT: pro via fallback\nRATIONALE: x' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig({ fallbackModel: 'gpt-4o-mini' }));
    expect(mockGenerate).toHaveBeenCalledTimes(6);
    expect(result.winnerAgentId).toBe('pro');
  });

  it('does not throw when judge call fails — falls back to last speaker', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: 'a' })
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: 'a2' })
      .mockResolvedValueOnce({ content: 'b2' })
      .mockRejectedValueOnce(new Error('judge crashed'));
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.winnerAgentId).toBe('con'); // last speaker
    expect(result.judgeRationale).toContain('[ERROR]');
  });

  it('handles empty (whitespace) participant responses without crashing', async () => {
    mockGenerate
      .mockResolvedValueOnce({ content: '   ' }) // pro r1 empty
      .mockResolvedValueOnce({ content: 'b' })
      .mockResolvedValueOnce({ content: '' }) // pro r2 empty
      .mockResolvedValueOnce({ content: 'b2' })
      .mockResolvedValueOnce({ content: 'WINNER: con\nARGUMENT: b\nRATIONALE: pro gave nothing' });
    const engine = new AgentDebateEngine();
    const result = await engine.run(makeConfig());
    expect(result.transcript.every(t => typeof t.argument === 'string')).toBe(true);
    expect(result.winnerAgentId).toBe('con');
  });
});
