import { describe, test, expect, afterEach, beforeAll } from 'bun:test';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Sandbox } from '../sandbox';
import { DEFAULT_SANDBOX_CONFIG, SandboxConfig } from '../sandbox-types';
import { resetAllQuotas } from '../sandbox-fs';
import { resetStore } from '../sandbox-store';
import type { Tool } from '../../types';
import { DATA_DIR } from '../sandbox-types';

const testAgentId = 'sandbox-e2e-test';
const sandboxRoot = path.resolve(DATA_DIR, 'sandboxes', testAgentId);

function makeFileTool(): Tool {
  return {
    name: 'read_file',
    description: 'Read a file',
    parameters: {},
    async execute(args: Record<string, unknown>) {
      return `content of ${args.path as string}`;
    },
  };
}

function makeFailingTool(): Tool {
  return {
    name: 'failing_tool',
    description: 'Always fails',
    parameters: {},
    async execute() {
      throw new Error('intentional failure');
    },
  };
}

beforeAll(async () => {
  await fs.rm(sandboxRoot, { recursive: true, force: true });
});

afterEach(async () => {
  resetAllQuotas();
  resetStore();
  await fs.rm(sandboxRoot, { recursive: true, force: true });
});

describe('Sandbox.create', () => {
  test('creates sandbox with enabled config', async () => {
    const sb = await Sandbox.create(testAgentId, { ...DEFAULT_SANDBOX_CONFIG, enabled: true });
    expect(sb.isEnabled).toBe(true);
    expect(sb.context.agentId).toBe(testAgentId);
    expect(sb.context.sandboxRoot).toBe(sandboxRoot);
    const dirExists = await fs.stat(sandboxRoot).then(() => true).catch(() => false);
    expect(dirExists).toBe(true);
  });

  test('creates sandbox with disabled config', async () => {
    const sb = await Sandbox.create(testAgentId, { ...DEFAULT_SANDBOX_CONFIG, enabled: false });
    expect(sb.isEnabled).toBe(false);
  });
});

describe('Sandbox.executeTool', () => {
  test('wraps successful tool execution with tag', async () => {
    const sb = await Sandbox.create(testAgentId, { ...DEFAULT_SANDBOX_CONFIG, enabled: true });
    const result = await sb.executeTool({
      tool: makeFileTool(),
      args: { path: 'test.txt' },
      agentId: testAgentId,
      execute: async () => 'file content',
    });
    expect(result.result).toBe('file content');
    expect((result as any).sandboxTag).toBe(testAgentId);
  });

  test('handles tool execution error', async () => {
    const sb = await Sandbox.create(testAgentId, { ...DEFAULT_SANDBOX_CONFIG, enabled: true });
    const result = await sb.executeTool({
      tool: makeFailingTool(),
      args: {},
      agentId: testAgentId,
      execute: async () => { throw new Error('fail'); },
    });
    expect(result.result).toBeNull();
    expect(result.error).toContain('fail');
  });
});
