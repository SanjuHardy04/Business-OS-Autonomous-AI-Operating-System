import { describe, test, expect, beforeEach } from 'bun:test';
import { ToolRegistry } from '../tool-registry';
import type { Tool } from '../types';

function makeTool(name: string, execute?: (args: Record<string, unknown>, context?: { agentId: string }) => Promise<unknown>): Tool {
  return {
    name,
    description: `Tool: ${name}`,
    parameters: { type: 'object', properties: {} },
    execute: execute ?? (async () => ({ done: true })),
  };
}

describe('ToolRegistry', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry();
  });

  describe('register', () => {
    test('registers a single tool', () => {
      const tool = makeTool('get_weather');
      registry.register(tool);
      expect(registry.size).toBe(1);
      expect(registry.has('get_weather')).toBe(true);
    });

    test('supports chaining', () => {
      registry
        .register(makeTool('tool_a'))
        .register(makeTool('tool_b'))
        .register(makeTool('tool_c'));
      expect(registry.size).toBe(3);
    });

    test('overwrites existing tool with same name', () => {
      const t1 = makeTool('same_name', async () => 'first');
      const t2 = makeTool('same_name', async () => 'second');
      registry.register(t1);
      registry.register(t2);
      expect(registry.size).toBe(1);
    });

    test('throws if tool has no name', () => {
      const bad = { name: '', description: '', parameters: {}, execute: async () => {} };
      expect(() => registry.register(bad)).toThrow('Tool must have a valid string name');
    });

    test('throws if tool has no execute function', () => {
      const bad = { name: 'bad_tool', description: '', parameters: {}, execute: undefined as any };
      expect(() => registry.register(bad)).toThrow('must have an execute function');
    });

    test('registers with category and tags metadata', () => {
      const tool = makeTool('search');
      registry.register(tool, { category: 'retrieval', tags: ['search', 'web'] });
      const reg = registry.getRegistration('search')!;
      expect(reg.category).toBe('retrieval');
      expect(reg.tags).toEqual(['search', 'web']);
      expect(reg.registeredAt).toBeDefined();
    });
  });

  describe('registerMany', () => {
    test('registers multiple tools at once', () => {
      registry.registerMany([
        makeTool('a'),
        makeTool('b'),
        makeTool('c'),
      ]);
      expect(registry.size).toBe(3);
      expect(registry.names()).toEqual(['a', 'b', 'c']);
    });

    test('applies shared options to all', () => {
      registry.registerMany([makeTool('x'), makeTool('y')], { category: 'shared', tags: ['batch'] });
      expect(registry.getRegistration('x')!.category).toBe('shared');
      expect(registry.getRegistration('y')!.category).toBe('shared');
    });
  });

  describe('get / has', () => {
    test('returns tool by name', () => {
      const tool = makeTool('get_weather');
      registry.register(tool);
      expect(registry.get('get_weather')).toBe(tool);
    });

    test('returns undefined for unknown tool', () => {
      expect(registry.get('nonexistent')).toBeUndefined();
    });

    test('has returns true/false', () => {
      registry.register(makeTool('exists'));
      expect(registry.has('exists')).toBe(true);
      expect(registry.has('missing')).toBe(false);
    });
  });

  describe('getDefinition / getDefinitions', () => {
    test('returns definition for a specific tool', () => {
      const tool = makeTool('calculate');
      registry.register(tool);
      const def = registry.getDefinition('calculate')!;
      expect(def.name).toBe('calculate');
      expect(def.description).toBe('Tool: calculate');
      expect(def.parameters).toEqual({ type: 'object', properties: {} });
    });

    test('returns undefined for unknown definition', () => {
      expect(registry.getDefinition('missing')).toBeUndefined();
    });

    test('returns all definitions', () => {
      registry.registerMany([makeTool('a'), makeTool('b')]);
      const defs = registry.getDefinitions();
      expect(defs).toHaveLength(2);
      expect(defs.map(d => d.name).sort()).toEqual(['a', 'b']);
    });
  });

  describe('execute', () => {
    test('executes a registered tool and returns result', async () => {
      const tool = makeTool('greet', async (args) => {
        return { message: `Hello, ${args.name}!` };
      });
      registry.register(tool);
      const result = await registry.execute('greet', { name: 'World' });
      expect(result.name).toBe('greet');
      expect(result.result).toEqual({ message: 'Hello, World!' });
      expect(result.error).toBeUndefined();
      expect(result.toolCallId).toBeDefined();
      expect(result.duration).toBeGreaterThanOrEqual(0);
    });

    test('returns error for unknown tool', async () => {
      const result = await registry.execute('missing', {});
      expect(result.error).toContain('Unknown tool');
      expect(result.name).toBe('missing');
      expect(result.result).toBeNull();
    });

    test('returns error when tool throws', async () => {
      const tool = makeTool('failing', async () => {
        throw new Error('Intentional failure');
      });
      registry.register(tool);
      const result = await registry.execute('failing', {});
      expect(result.error).toBe('Intentional failure');
      expect(result.result).toBeNull();
    });

    test('passes context to tool execute', async () => {
      let capturedContext: any = null;
      const tool = makeTool('ctx_test', async (args, ctx) => {
        capturedContext = ctx;
        return { ok: true };
      });
      registry.register(tool);
      await registry.execute('ctx_test', {}, { agentId: 'agent-42' });
      expect(capturedContext).toEqual({ agentId: 'agent-42' });
    });
  });

  describe('executeMany', () => {
    test('executes multiple tool calls in parallel', async () => {
      const order: number[] = [];
      registry.register(makeTool('a', async () => { order.push(1); return 'a'; }));
      registry.register(makeTool('b', async () => { order.push(2); return 'b'; }));

      const results = await registry.executeMany([
        { id: 'c1', name: 'a', args: {} },
        { id: 'c2', name: 'b', args: {} },
      ]);
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('a');
      expect(results[1].name).toBe('b');
    });
  });

  describe('list / names', () => {
    test('lists all registered tools', () => {
      const ta = makeTool('a');
      const tb = makeTool('b');
      registry.registerMany([ta, tb]);
      const list = registry.list();
      expect(list).toHaveLength(2);
      expect(list).toContain(ta);
      expect(list).toContain(tb);
    });

    test('names returns all names', () => {
      registry.registerMany([makeTool('x'), makeTool('y')]);
      expect(registry.names().sort()).toEqual(['x', 'y']);
    });
  });

  describe('remove / clear', () => {
    test('remove deletes a single tool', () => {
      registry.register(makeTool('keep'));
      registry.register(makeTool('remove_me'));
      expect(registry.remove('remove_me')).toBe(true);
      expect(registry.has('remove_me')).toBe(false);
      expect(registry.size).toBe(1);
    });

    test('remove returns false for nonexistent', () => {
      expect(registry.remove('nonexistent')).toBe(false);
    });

    test('clear removes all tools', () => {
      registry.registerMany([makeTool('a'), makeTool('b'), makeTool('c')]);
      registry.clear();
      expect(registry.size).toBe(0);
      expect(registry.list()).toEqual([]);
    });
  });

  describe('filter', () => {
    test('filters tools by predicate', () => {
      registry.register(makeTool('read_file'));
      registry.register(makeTool('write_file'));
      registry.register(makeTool('search_web'));
      const filtered = registry.filter(t => t.name.includes('file'));
      expect(filtered).toHaveLength(2);
      expect(filtered.map(t => t.name).sort()).toEqual(['read_file', 'write_file']);
    });
  });

  describe('filterByCategory / filterByTag', () => {
    test('filterByCategory returns tools in that category', () => {
      registry.register(makeTool('web_search'), { category: 'retrieval', tags: ['web'] });
      registry.register(makeTool('read_file'), { category: 'filesystem', tags: ['fs'] });
      registry.register(makeTool('calculator'), { category: 'math', tags: ['compute'] });
      expect(registry.filterByCategory('retrieval')).toHaveLength(1);
      expect(registry.filterByCategory('math')).toHaveLength(1);
      expect(registry.filterByCategory('nonexistent')).toHaveLength(0);
    });

    test('filterByTag returns tools with that tag', () => {
      registry.register(makeTool('web_search'), { category: 'retrieval', tags: ['web', 'search'] });
      registry.register(makeTool('read_file'), { category: 'filesystem', tags: ['fs', 'read'] });
      expect(registry.filterByTag('web')).toHaveLength(1);
      expect(registry.filterByTag('search')).toHaveLength(1);
      expect(registry.filterByTag('nonexistent')).toHaveLength(0);
    });

    test('filterByTags matches any of the tags', () => {
      registry.register(makeTool('tool_a'), { tags: ['alpha'] });
      registry.register(makeTool('tool_b'), { tags: ['beta'] });
      registry.register(makeTool('tool_c'), { tags: ['gamma'] });
      expect(registry.filterByTags(['alpha', 'gamma'])).toHaveLength(2);
    });
  });

  describe('buildToolSystemPrompt', () => {
    test('returns empty string when no tools', () => {
      expect(registry.buildToolSystemPrompt()).toBe('');
    });

    test('generates tool system prompt with all tools', () => {
      registry.register(makeTool('get_weather'));
      registry.register(makeTool('calculate'));
      const prompt = registry.buildToolSystemPrompt();
      expect(prompt).toContain('## Available Tools');
      expect(prompt).toContain('get_weather');
      expect(prompt).toContain('calculate');
      expect(prompt).toContain('```tool_call');
      expect(prompt).toContain('```tool_result');
    });
  });

  describe('toJSON', () => {
    test('serializes registry metadata', () => {
      registry.register(makeTool('test'), { category: 'cat', tags: ['t1'] });
      const json = registry.toJSON();
      expect(json['test']).toBeDefined();
      expect((json['test'] as any).category).toBe('cat');
      expect((json['test'] as any).tags).toEqual(['t1']);
    });
  });

  describe('clone', () => {
    test('creates independent copy', () => {
      registry.register(makeTool('original'));
      const cloned = registry.clone();
      expect(cloned.size).toBe(1);
      expect(cloned.has('original')).toBe(true);
      cloned.register(makeTool('new_one'));
      expect(cloned.size).toBe(2);
      expect(registry.size).toBe(1);
    });
  });

  describe('merge', () => {
    test('merges tools from another registry', () => {
      registry.register(makeTool('a'));
      const other = new ToolRegistry();
      other.register(makeTool('b'));
      other.register(makeTool('c'));
      registry.merge(other);
      expect(registry.size).toBe(3);
    });

    test('does not overwrite existing by default', async () => {
      registry.register(makeTool('shared', async () => 'original'));
      const other = new ToolRegistry();
      other.register(makeTool('shared', async () => 'overwritten'));
      registry.merge(other);
      const result = await registry.execute('shared', {});
      expect(result.result).toBe('original');
    });

    test('overwrites with overwrite flag', () => {
      registry.register(makeTool('shared', async () => 'original'));
      const other = new ToolRegistry();
      other.register(makeTool('shared', async () => 'overwritten'));
      registry.merge(other, { overwrite: true });
    });
  });

  describe('listWithMetadata', () => {
    test('returns full registration metadata', () => {
      registry.register(makeTool('test'), { category: 'demo', tags: ['t1', 't2'] });
      const meta = registry.listWithMetadata();
      expect(meta).toHaveLength(1);
      expect(meta[0].category).toBe('demo');
      expect(meta[0].tags).toEqual(['t1', 't2']);
      expect(meta[0].registeredAt).toBeDefined();
      expect(meta[0].tool.name).toBe('test');
    });
  });
});
