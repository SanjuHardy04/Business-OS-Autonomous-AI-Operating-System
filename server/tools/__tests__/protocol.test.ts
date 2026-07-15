import { describe, test, expect, vi, beforeEach } from 'bun:test';
import { ToolRegistry } from '../../agents/tool-registry';
import { ToolUseProtocol } from '../protocol';
import type { Tool } from '../../agents/types';

vi.mock('../../ai/router', () => ({
  generate: vi.fn(),
}));

import { generate } from '../../ai/router';

const mockGenerate = generate as ReturnType<typeof vi.fn>;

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

function toolCallBlock(name: string, args: Record<string, unknown>): string {
  return '```tool_call\n' + JSON.stringify({ name, arguments: args }) + '\n```';
}

function toolCallSimple(name: string, args: Record<string, unknown>): string {
  return '```tool_call\n' + JSON.stringify({ name, args }) + '\n```';
}

describe('ToolUseProtocol — Best-case scenarios', () => {
  let registry: ToolRegistry;
  let protocol: ToolUseProtocol;

  beforeEach(() => {
    mockGenerate.mockReset();
    registry = new ToolRegistry();
    protocol = new ToolUseProtocol(registry);
  });

  test('Simple Q&A — no tool calls, single iteration', async () => {
    mockGenerate.mockResolvedValue({
      content: 'Paris is the capital of France.',
    });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'What is the capital of France?',
    });

    expect(result.finalContent).toBe('Paris is the capital of France.');
    expect(result.iterations).toBe(1);
    expect(result.toolCalls).toBe(0);
    expect(result.stoppedReason).toBe('completed');
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].parsedToolCalls).toHaveLength(0);
  });

  test('Single tool call — weather lookup', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Let me check the weather.${toolCallBlock('get_weather', { city: 'Tokyo' })}`,
      })
      .mockResolvedValue({
        content: 'The weather in Tokyo is 22°C and sunny.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'What is the weather in Tokyo?',
    });

    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(0);
    expect(result.finalContent).toContain('Let me check the weather.');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].toolResults).toHaveLength(1);
    expect(result.steps[0].toolResults[0].result).toEqual({
      city: 'Tokyo', temperature: 22, unit: 'C', condition: 'sunny',
    });
  });

  test('Multiple tools in single response', async () => {
    registry.register(mockWeatherTool);
    registry.register(mockCalculatorTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Analyzing data.${toolCallBlock('get_weather', { city: 'Tokyo' })}${toolCallBlock('calculate', { a: 10, b: 20, operation: '+' })}`,
      })
      .mockResolvedValue({
        content: 'Done analyzing.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Get Tokyo weather and calculate 10+20',
      maxIterations: 3,
    });

    expect(result.toolCalls).toBe(2);
    expect(result.steps[0].toolResults).toHaveLength(2);
  });

  test('Multi-turn ReAct — tool result fed back to next turn', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Let me check.${toolCallBlock('get_weather', { city: 'Tokyo' })}`,
      })
      .mockResolvedValueOnce({
        content: 'The weather in Tokyo is 22°C and sunny. That is warm!',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'What is the weather in Tokyo? Is it warm?',
      maxIterations: 5,
    });

    expect(result.iterations).toBe(2);
    expect(result.toolCalls).toBe(1);
    expect(result.finalContent).toContain('22°C');
    expect(result.finalContent).toContain('warm');
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].parsedToolCalls).toHaveLength(1);
    expect(result.steps[0].toolResults).toHaveLength(1);
    expect(result.steps[0].toolResults[0].result).toEqual({
      city: 'Tokyo', temperature: 22, unit: 'C', condition: 'sunny',
    });
    expect(result.steps[1].parsedToolCalls).toHaveLength(0);
  });

  test('Uses tool result in subsequent LLM call', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Checking weather.${toolCallBlock('get_weather', { city: 'London' })}`,
      })
      .mockResolvedValueOnce({
        content: 'London is 22°C and sunny.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Weather in London?',
      maxIterations: 5,
    });

    const secondPrompt = result.steps[1].prompt;
    expect(secondPrompt).toContain('sunny');
    expect(result.finalContent).toContain('22°C');
  });
});

describe('ToolUseProtocol — Edge cases', () => {
  let registry: ToolRegistry;
  let protocol: ToolUseProtocol;

  beforeEach(() => {
    mockGenerate.mockReset();
    registry = new ToolRegistry();
    protocol = new ToolUseProtocol(registry);
  });

  test('Empty task returns immediately', async () => {
    const result = await protocol.execute({
      agentId: 'test-agent',
      task: '',
    });

    expect(result.finalContent).toBe('');
    expect(result.iterations).toBe(0);
    expect(result.stoppedReason).toBe('completed');
  });

  test('Whitespace-only task returns immediately', async () => {
    const result = await protocol.execute({
      agentId: 'test-agent',
      task: '   ',
    });

    expect(result.iterations).toBe(0);
  });

  test('Unknown tool returns error result', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Calling unknown tool.${toolCallBlock('nonexistent_tool', {})}`,
      })
      .mockResolvedValue({
        content: 'Unknown tool did not work.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Call an unknown tool',
    });

    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(1);
    expect(result.steps[0].toolResults[0].error).toContain('Unknown tool');
  });

  test('Tool execution failure is reported as error', async () => {
    registry.register(mockFailingTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Calling failing tool.${toolCallBlock('failing_tool', {})}`,
      })
      .mockResolvedValue({
        content: 'The tool failed.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Call a tool that fails',
    });

    expect(result.toolErrors).toBe(1);
    expect(result.steps[0].toolResults[0].error).toBe('Intentional tool failure');
  });

  test('Max tool errors stops execution', async () => {
    registry.register(mockFailingTool);

    mockGenerate.mockResolvedValue({
      content: `Failing again.${toolCallBlock('failing_tool', {})}`,
    });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Fail repeatedly',
      maxToolErrors: 1,
      maxIterations: 10,
    });

    expect(result.toolErrors).toBe(1);
    expect(result.stoppedReason).toBe('max_tool_errors');
  });

  test('Max iterations stops execution', async () => {
    registry.register(mockWeatherTool);

    mockGenerate.mockResolvedValue({
      content: `Calling tool.${toolCallBlock('get_weather', { city: 'Tokyo' })}`,
    });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Loop me',
      maxIterations: 1,
    });

    expect(result.iterations).toBe(1);
    expect(result.stoppedReason).toBe('max_iterations');
  });

  test('Empty AI response stops with error', async () => {
    mockGenerate.mockResolvedValue({ content: '' });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Get empty response',
    });

    expect(result.stoppedReason).toBe('error');
    expect(result.finalContent).toBe('');
  });

  test('Null AI response stops with error', async () => {
    mockGenerate.mockResolvedValue({ content: null });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Get null response',
    });

    expect(result.stoppedReason).toBe('error');
  });

  test('AI provider throws error', async () => {
    mockGenerate.mockRejectedValue(new Error('API key expired'));

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Trigger error',
    });

    expect(result.stoppedReason).toBe('error');
  });

  test('Events emitted for each action', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Checking weather.${toolCallBlock('get_weather', { city: 'Paris' })}`,
      })
      .mockResolvedValue({
        content: 'Paris is warm.',
      });

    const events: any[] = [];
    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Weather in Paris?',
      onEvent: (e) => { events.push(e); },
    });

    expect(result.toolCalls).toBe(1);
    expect(events.some(e => e.type === 'tool_call')).toBe(true);
    expect(events.some(e => e.type === 'tool_result')).toBe(true);
    expect(events.some(e => e.type === 'done')).toBe(true);
  });

  test('Tool call with simple args format', async () => {
    registry.register(mockCalculatorTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `Calculating.${toolCallSimple('calculate', { a: 5, b: 3, operation: '+' })}`,
      })
      .mockResolvedValue({
        content: 'Result is 8.',
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Calculate 5+3',
    });

    expect(result.toolCalls).toBe(1);
    expect(result.toolErrors).toBe(0);
  });
});

describe('ToolUseProtocol — Run result metadata', () => {
  let registry: ToolRegistry;
  let protocol: ToolUseProtocol;

  beforeEach(() => {
    mockGenerate.mockReset();
    registry = new ToolRegistry();
    protocol = new ToolUseProtocol(registry);
  });

  test('Includes agentId and task in result', async () => {
    mockGenerate.mockResolvedValue({ content: 'Done.' });

    const result = await protocol.execute({
      agentId: 'custom-agent',
      task: 'My task',
    });

    expect(result.agentId).toBe('custom-agent');
    expect(result.task).toBe('My task');
    expect(result.runId).toBeDefined();
  });

  test('Duration is measured', async () => {
    mockGenerate.mockResolvedValue({ content: 'Done.' });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Quick task',
    });

    expect(result.duration).toBeGreaterThanOrEqual(0);
  });

  test('Custom system prompt is included', async () => {
    mockGenerate.mockResolvedValue({ content: 'OK.' });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Task',
      systemPrompt: 'You are a helpful assistant.',
    });

    expect(result.steps[0].systemPrompt).toContain('You are a helpful assistant.');
  });

  test('Events array in result contains all events', async () => {
    mockGenerate.mockResolvedValue({ content: 'Final answer.' });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Simple task',
    });

    expect(result.events.length).toBeGreaterThan(0);
    expect(result.events[result.events.length - 1].type).toBe('done');
  });

  test('Multiple iterations produce multiple steps', async () => {
    registry.register(mockWeatherTool);

    mockGenerate
      .mockResolvedValueOnce({
        content: `First call.${toolCallBlock('get_weather', { city: 'Tokyo' })}`,
      })
      .mockResolvedValueOnce({
        content: `Second analysis.`,
      });

    const result = await protocol.execute({
      agentId: 'test-agent',
      task: 'Multi-step',
      maxIterations: 5,
    });

    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].iteration).toBe(1);
    expect(result.steps[1].iteration).toBe(2);
  });
});
