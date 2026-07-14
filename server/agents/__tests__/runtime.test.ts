import { describe, test, expect, vi, beforeEach, afterEach } from 'bun:test';
import { AgentRuntime, agentRuntime } from '../agent-runtime';
import { steeringController } from '../steering';
import type { RunConfig, RunResult, Tool } from '../types';
import type { StreamEvent } from '../stream-types';

vi.mock('../../ai/router', () => ({
  generate: vi.fn(),
}));

import { generate } from '../../ai/router';

const mockGenerate = generate as ReturnType<typeof vi.fn>;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function makeTool(name: string, execute: (args: Record<string, unknown>) => Promise<unknown>): Tool {
  return {
    name,
    description: `Mock tool: ${name}`,
    parameters: { type: 'object', properties: {} },
    execute,
  };
}

const mockWeatherTool = makeTool('get_weather', async (args) => {
  const city = String(args.city ?? 'unknown');
  return { city, temperature: 22, unit: 'C', condition: 'sunny' };
});

const mockCalculatorTool = makeTool('calculate', async (args) => {
  const a = Number(args.a ?? 0);
  const b = Number(args.b ?? 0);
  const op = String(args.operation ?? '+');
  switch (op) {
    case '+': return { result: a + b };
    case '-': return { result: a - b };
    case '*': return { result: a * b };
    case '/':
      if (b === 0) throw new Error('Division by zero');
      return { result: a / b };
    default: throw new Error(`Unknown operation: ${op}`);
  }
});

const mockSearchTool = makeTool('search_knowledge', async (args) => {
  const query = String(args.query ?? '');
  return { results: [`Result for "${query}"`] };
});

const mockFailingTool = makeTool('failing_tool', async () => {
  throw new Error('Intentional tool failure');
});

const defaultConfig = (overrides: Partial<RunConfig> = {}): RunConfig => ({
  agentId: 'test-agent',
  task: 'What is the weather in Tokyo?',
  tools: [],
  ...overrides,
});

function assertDoneEvent(events: StreamEvent[]) {
  const done = events.find(e => e.type === 'done') as any;
  expect(done).toBeDefined();
  return done;
}

describe('AgentRuntime — Best-case scenarios', () => {
  beforeEach(() => {
    mockGenerate.mockReset();
    steeringController.clear('test-agent');
  });

  afterEach(() => {
    steeringController.clear('test-agent');
  });

  test('Simple Q&A — no tool calls, single iteration', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Tokyo has mild winters and warm summers.',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({ task: 'What is the weather in Tokyo?' }));

    expect(result.iterations).toBe(1);
    expect(result.toolCalls).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toContain('Tokyo has mild winters');
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  test('Single tool call — one iteration with tool use', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: 'Let me check the weather.\n```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 60, output: 30 },
        };
      }
      return {
        content: 'The weather in Tokyo is 22°C and sunny.',
        model: 'claude-sonnet-5',
        usage: { input: 120, output: 15 },
      };
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'What is the weather in Tokyo?',
      tools: [mockWeatherTool],
    }));

    expect(result.iterations).toBe(2);
    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toContain('22°C');
    expect(mockGenerate).toHaveBeenCalledTimes(2);
  });

  test('Multi-tool chain — weather then calculate', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: 'Getting weather.\n```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 60, output: 20 },
        };
      }
      if (callCount === 2) {
        return {
          content: 'Now calculating.\n```tool_call\n{"name":"calculate","arguments":{"a":22,"b":10,"operation":"+"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 120, output: 25 },
        };
      }
      return {
        content: 'The temperature is 22°C. Adding 10 gives 32.',
        model: 'claude-sonnet-5',
        usage: { input: 200, output: 15 },
      };
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Get weather and add 10',
      tools: [mockWeatherTool, mockCalculatorTool],
    }));

    expect(result.iterations).toBe(3);
    expect(result.toolCalls).toBe(2);
    expect(result.toolErrors).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toContain('32');
  });

  test('Tool with error recovery — tool fails, agent recovers', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: 'Using calculator.\n```tool_call\n{"name":"calculate","arguments":{"a":10,"b":0,"operation":"/"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 60, output: 20 },
        };
      }
      expect(callCount).toBe(2);
      return {
        content: 'Division by zero is not allowed. Cannot divide by zero.',
        model: 'claude-sonnet-5',
        usage: { input: 120, output: 15 },
      };
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Divide 10 by 0',
      tools: [mockCalculatorTool],
    }));

    expect(result.iterations).toBe(2);
    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(1);
    expect(result.stoppedReason).toBe('completed');
    expect(result.finalContent).toContain('not allowed');
  });

  test('Multiple tool calls in one iteration', async () => {
    mockGenerate.mockReset();
    mockGenerate.mockResolvedValueOnce({
      content: 'Checking multiple cities.\n```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```\n```tool_call\n{"name":"get_weather","arguments":{"city":"Paris"}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 60, output: 40 },
    });
    mockGenerate.mockResolvedValueOnce({
      content: 'Tokyo: 22°C, Paris: 18°C.',
      model: 'claude-sonnet-5',
      usage: { input: 160, output: 15 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Compare weather in Tokyo and Paris',
      tools: [mockWeatherTool],
    }));

    expect(result.iterations).toBe(2);
    expect(result.toolCalls).toBe(2);
    expect(result.toolErrors).toBe(0);
    expect(result.stoppedReason).toBe('completed');
  });
});

describe('AgentRuntime — Worst-case scenarios', () => {
  beforeEach(() => {
    mockGenerate.mockReset();
    steeringController.clear('test-agent');
  });

  afterEach(() => {
    steeringController.clear('test-agent');
  });

  test('Provider failure — returns error and stops', async () => {
    mockGenerate.mockRejectedValue(new Error('API connection timeout'));

    const result = await agentRuntime.run(defaultConfig({
      task: 'Say hello',
    }));

    expect(result.stoppedReason).toBe('error');
    expect(result.toolErrors).toBe(0);
    expect(result.iterations).toBe(1);

    const errorEvents = result.events.filter(e => e.type === 'error');
    expect(errorEvents.length).toBeGreaterThanOrEqual(1);
    const err = errorEvents[0] as any;
    expect(err.code).toBe('PROVIDER_ERROR');
    expect(err.message).toContain('connection timeout');
  });

  test('Max iterations cap prevents infinite loop', async () => {
    mockGenerate.mockResolvedValue({
      content: '```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Keep getting weather forever',
      tools: [mockWeatherTool],
      maxIterations: 5,
    }));

    expect(result.stoppedReason).toBe('max_iterations');
    expect(result.iterations).toBe(5);
    expect(result.toolCalls).toBe(5);
  });

  test('Max tool errors stops execution', async () => {
    mockGenerate.mockResolvedValue({
      content: '```tool_call\n{"name":"failing_tool","arguments":{}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Call failing tool',
      tools: [mockFailingTool],
      maxToolErrors: 3,
    }));

    expect(result.stoppedReason).toBe('max_tool_errors');
    expect(result.toolErrors).toBe(3);
    expect(result.iterations).toBe(3);
  });

  test('Unknown tool call — reports error but continues', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: '```tool_call\n{"name":"nonexistent_tool","arguments":{"x":1}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 50, output: 20 },
        };
      }
      return {
        content: 'Done with backup plan.',
        model: 'claude-sonnet-5',
        usage: { input: 100, output: 10 },
      };
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Use a tool that does not exist',
      tools: [mockWeatherTool],
    }));

    expect(result.stoppedReason).toBe('completed');
    expect(result.iterations).toBe(2);
    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(1);

    const toolResults = result.events.filter(e => e.type === 'tool_result') as any[];
    expect(toolResults.length).toBe(1);
    expect(toolResults[0].error).toContain('nonexistent_tool');
  });

  test('Malformed tool call — skipped gracefully', async () => {
    mockGenerate.mockResolvedValueOnce({
      content: '```tool_call\n{invalid json here}\n```\nActual response continues.',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Say hello',
      tools: [mockWeatherTool],
    }));

    expect(result.stoppedReason).toBe('completed');
    expect(result.iterations).toBe(1);
    expect(result.toolCalls).toBe(0);
    expect(result.finalContent).toContain('Actual response continues');
  });

  test('Empty task — returns immediately', async () => {
    const result = await agentRuntime.run(defaultConfig({
      task: '',
    }));

    expect(result.iterations).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  test('Whitespace-only task — returns immediately', async () => {
    const result = await agentRuntime.run(defaultConfig({
      task: '   \n  \t  ',
    }));

    expect(result.iterations).toBe(0);
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  test('Concurrent run for same agent is rejected', async () => {
    mockGenerate.mockImplementation(async () => {
      await sleep(200);
      return {
        content: 'done',
        model: 'claude-sonnet-5',
        usage: { input: 10, output: 5 },
      };
    });

    const run1 = agentRuntime.run(defaultConfig({ task: 'slow task' }));

    await sleep(50);

    const run2 = agentRuntime.run(defaultConfig({ task: 'second task' }));

    await expect(run2).rejects.toThrow(/already has a running session/);

    const result1 = await run1;
    expect(result1.stoppedReason).toBe('completed');
  });

  test('Event stream ordering — done is always last', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Hello world.',
      model: 'claude-sonnet-5',
      usage: { input: 10, output: 5 },
    });

    const events: StreamEvent[] = [];
    const result = await agentRuntime.run(defaultConfig({
      task: 'Say hello',
      onEvent: (e) => { events.push(e); },
    }));

    if (events.length > 0) {
      expect(events[events.length - 1].type).toBe('done');
    }
    expect(result.events[result.events.length - 1].type).toBe('done');
  });

  test('All tools fail sequentially hits maxToolErrors', async () => {
    mockGenerate.mockResolvedValue({
      content: '```tool_call\n{"name":"failing_tool","arguments":{}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Fail repeatedly',
      tools: [mockFailingTool],
      maxToolErrors: 2,
    }));

    expect(result.stoppedReason).toBe('max_tool_errors');
    expect(result.toolErrors).toBe(2);
  });
});

describe('AgentRuntime — Steering signals', () => {
  const testAgentId = 'steering-test-agent';

  beforeEach(() => {
    mockGenerate.mockReset();
    steeringController.clear(testAgentId);
  });

  afterEach(() => {
    steeringController.clear(testAgentId);
  });

  test('STOP signal stops execution mid-loop', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 2) {
        steeringController.setSignal(testAgentId, 'STOP', 'user requested stop');
      }
      return {
        content: '```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
        model: 'claude-sonnet-5',
        usage: { input: 50, output: 20 },
      };
    });

    const result = await agentRuntime.run({
      agentId: testAgentId,
      task: 'Keep calling weather tool',
      tools: [mockWeatherTool],
      maxIterations: 10,
    });

    expect(result.stoppedReason).toBe('steering_stop');
    expect(result.iterations).toBeLessThan(10);
  });

  test('PAUSE then RESUME continues execution', async () => {
    let callCount = 0;
    mockGenerate.mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          content: '```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 50, output: 20 },
        };
      }
      if (callCount === 2) {
        return {
          content: '```tool_call\n{"name":"get_weather","arguments":{"city":"Paris"}}\n```',
          model: 'claude-sonnet-5',
          usage: { input: 100, output: 20 },
        };
      }
      return {
        content: 'Done with both cities.',
        model: 'claude-sonnet-5',
        usage: { input: 160, output: 10 },
      };
    });

    steeringController.setSignal(testAgentId, 'PAUSE', 'testing pause');

    const runPromise = agentRuntime.run({
      agentId: testAgentId,
      task: 'Weather for Tokyo and Paris',
      tools: [mockWeatherTool, mockSearchTool],
      maxIterations: 5,
    });

    await sleep(100);

    expect(steeringController.getSignal(testAgentId)).toBe('PAUSE');

    steeringController.setSignal(testAgentId, 'RUN', 'resume');

    const result = await runPromise;

    expect(result.stoppedReason).toBe('completed');
    expect(result.iterations).toBeGreaterThanOrEqual(2);
  });

  test('PAUSE then STOP halts execution', async () => {
    steeringController.setSignal(testAgentId, 'PAUSE', 'testing pause->stop');

    const runPromise = agentRuntime.run({
      agentId: testAgentId,
      task: 'Say hello',
      tools: [mockWeatherTool],
      maxIterations: 10,
    });

    await sleep(100);
    steeringController.setSignal(testAgentId, 'STOP', 'stop from pause');

    const result = await runPromise;
    expect(result.stoppedReason).toBe('steering_stop');
    expect(result.iterations).toBe(0);
  });
});

describe('AgentRuntime — Edge cases', () => {
  beforeEach(() => {
    mockGenerate.mockReset();
    steeringController.clear('test-agent');
  });

  afterEach(() => {
    steeringController.clear('test-agent');
  });

  test('Tools parameter defaulted to empty array', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Just a regular answer with no tools needed.',
      model: 'claude-sonnet-5',
      usage: { input: 10, output: 5 },
    });

    const config: RunConfig = {
      agentId: 'test-agent',
      task: 'Say hello',
    };

    const result = await agentRuntime.run(config);
    expect(result.stoppedReason).toBe('completed');
    expect(result.toolCalls).toBe(0);
  });

  test('Tool result with non-string result value', async () => {
    mockGenerate.mockResolvedValueOnce({
      content: '```tool_call\n{"name":"calculate","arguments":{"a":42,"b":8,"operation":"*"}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });
    mockGenerate.mockResolvedValueOnce({
      content: '42 * 8 = 336',
      model: 'claude-sonnet-5',
      usage: { input: 120, output: 10 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Multiply 42 by 8',
      tools: [mockCalculatorTool],
    }));

    expect(result.stoppedReason).toBe('completed');
    expect(result.toolCalls).toBe(1);
    expect(result.finalContent).toContain('336');
  });

  test('Tool call with duplicate entries deduplicated', async () => {
    mockGenerate.mockResolvedValueOnce({
      content: '```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```\n```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 30 },
    });
    mockGenerate.mockResolvedValueOnce({
      content: 'Tokyo is warm.',
      model: 'claude-sonnet-5',
      usage: { input: 120, output: 10 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Weather for Tokyo',
      tools: [mockWeatherTool],
    }));

    expect(result.toolCalls).toBe(1);
  });

  test('Model override works via config', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Custom model response.',
      model: 'claude-opus-4-8',
      usage: { input: 10, output: 5 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Test',
      model: 'claude-opus-4-8',
    }));

    expect(result.stoppedReason).toBe('completed');
    expect(mockGenerate).toHaveBeenCalled();
  });

  test('RunResult contains correct metadata', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Done.',
      model: 'claude-sonnet-5',
      usage: { input: 10, output: 5 },
    });

    const start = Date.now();
    const result = await agentRuntime.run(defaultConfig({ task: 'Test metadata' }));
    const duration = Date.now() - start;

    expect(result.agentId).toBe('test-agent');
    expect(result.runId).toBeDefined();
    expect(result.runId.length).toBeGreaterThan(0);
    expect(result.task).toBe('Test metadata');
    expect(result.duration).toBeGreaterThanOrEqual(0);
    expect(result.duration).toBeLessThanOrEqual(duration + 100);
    expect(result.events.length).toBeGreaterThanOrEqual(1);
  });

  test('System prompt is passed through to generate', async () => {
    let capturedSystem = '';
    mockGenerate.mockImplementation(async (_prompt: string, system?: string) => {
      capturedSystem = system ?? '';
      return {
        content: 'Response with system context.',
        model: 'claude-sonnet-5',
        usage: { input: 20, output: 10 },
      };
    });

    await agentRuntime.run(defaultConfig({
      task: 'Do something',
      systemPrompt: 'You are a helpful test agent.',
    }));

    expect(capturedSystem).toContain('You are a helpful test agent.');
  });

  test('No tools but model returns tool call — gracefully ignored', async () => {
    mockGenerate.mockResolvedValueOnce({
      content: 'Here is a tool call anyway.\n```tool_call\n{"name":"get_weather","arguments":{"city":"Tokyo"}}\n```',
      model: 'claude-sonnet-5',
      usage: { input: 50, output: 20 },
    });

    const result = await agentRuntime.run(defaultConfig({
      task: 'Say hello',
      tools: [],
    }));

    expect(result.stoppedReason).toBe('completed');
    expect(result.iterations).toBe(1);
    expect(result.toolCalls).toBe(0);
  });
});

describe('AgentRuntime — AgentRuntime class (custom instance)', () => {
  test('Can create a new instance and it works', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Instance test OK.',
      model: 'claude-sonnet-5',
      usage: { input: 10, output: 5 },
    });

    const runtime = new AgentRuntime();
    const result = await runtime.run({
      agentId: 'custom-instance',
      task: 'Test custom instance',
    });

    expect(result.finalContent).toContain('Instance test OK');
    expect(result.agentId).toBe('custom-instance');
  });
});
