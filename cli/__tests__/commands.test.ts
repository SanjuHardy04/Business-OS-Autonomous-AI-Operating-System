import { describe, it, expect, beforeEach } from 'bun:test';
import { CliRegistry, cliRegistry, tokenize } from '../registry';
import { registerAgentCommands } from '../commands';
import { agentConfigStore } from '../../server/agents/agent-config-store';
import { blueprintSystem } from '../../server/agents/blueprint';
import { AgentConfigSchema } from '../../server/agents/agent-config-types';
import { resetStore } from '../../server/tunnel/tunnel-store';

const cfg = AgentConfigSchema.parse({
  id: 'cli-test-agent',
  name: 'CLI Test Agent',
  role: 'test',
  model: 'haiku',
  autonomyLevel: 2,
  tier: 'worker',
});

describe('CLI tokenizer', () => {
  it('splits simple input', () => {
    expect(tokenize('aethos start ceo-ai')).toEqual(['aethos', 'start', 'ceo-ai']);
  });
  it('handles quoted args', () => {
    expect(tokenize('deploy "my blueprint"')).toEqual(['deploy', 'my blueprint']);
  });
  it('parses flags', () => {
    const r = tokenize('start a --force --model=opus');
    expect(r).toEqual(['start', 'a', '--force', '--model=opus']);
  });
});

describe('CLI Registry', () => {
  let reg: CliRegistry;
  beforeEach(() => {
    reg = new CliRegistry();
  });

  it('registers and lists commands', () => {
    reg.register({ name: 'x', description: 'd', usage: 'x', args: [], run: () => ({ code: 0, output: 'ok' }) });
    expect(reg.has('x')).toBe(true);
    expect(reg.list()).toHaveLength(1);
  });

  it('rejects command without name', () => {
    expect(() => reg.register({ name: '', description: '', usage: '', args: [], run: () => ({ code: 0, output: '' }) })).toThrow();
  });

  it('parses input into command/positional/flags', () => {
    const p = reg.parse('start a --force');
    expect(p.command).toBe('start');
    expect(p.positional).toEqual(['a']);
    expect(p.flags.force).toBe(true);
  });

  it('returns unknown command error', async () => {
    const res = await reg.execute('nope');
    expect(res.code).toBe(1);
    expect(res.output).toMatch(/Unknown command/);
  });

  it('errors on missing required arg', async () => {
    reg.register({ name: 'start', description: '', usage: 'start <id>', args: [{ name: 'id', required: true, description: '' }], run: () => ({ code: 0, output: '' }) });
    const res = await reg.execute('start');
    expect(res.code).toBe(2);
    expect(res.output).toMatch(/Missing required argument/);
  });
});

describe('Agent CLI commands', () => {
  beforeEach(() => {
    agentConfigStore.reset();
    blueprintSystem.reset();
    agentConfigStore.save(cfg);
  });

  it('lists agents', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('agents');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/cli-test-agent/);
  });

  it('starts an agent (deploy transition)', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('start cli-test-agent');
    expect(res.code).toBe(0);
    expect(blueprintSystem.getState('cli-test-agent')).toBe('deploy');
  });

  it('returns error for unknown agent start', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('start nope');
    expect(res.code).toBe(1);
  });

  it('shows status', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('status');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/cli-test-agent/);
  });

  it('deploys from blueprint', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('deploy cli-test-agent');
    expect(res.code).toBe(0);
    expect(blueprintSystem.getState('cli-test-agent')).toBe('deploy');
  });

  it('snapshots an agent', async () => {
    registerAgentCommands(cliRegistry);
    const res = await cliRegistry.execute('snapshot cli-test-agent');
    expect(res.code).toBe(0);
    expect(blueprintSystem.hasSnapshot('cli-test-agent')).toBe(true);
  });

  it('garbage collects uninstalled agents', async () => {
    registerAgentCommands(cliRegistry);
    blueprintSystem.transition('cli-test-agent', 'deploy');
    blueprintSystem.uninstall('cli-test-agent');
    const res = await cliRegistry.execute('gc');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/Garbage collected 1/);
  });
});

describe('Tunnel CLI command', () => {
  beforeEach(() => {
    resetStore();
    registerAgentCommands(cliRegistry);
  });

  it('tunnel command without args shows usage', async () => {
    const res = await cliRegistry.execute('tunnel');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/Usage/);
  });

  it('tunnel command starts tunnel for any agentId', async () => {
    const res = await cliRegistry.execute('tunnel test-agent');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/running|error/);
  });

  it('tunnel command with --port flag passes port', async () => {
    const res = await cliRegistry.execute('tunnel test-agent --port=5000');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/5000/);
  });

  it('tunnel --help shows usage', async () => {
    const res = await cliRegistry.execute('tunnel --help');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/agentId|port|key/i);
  });

  it('tunnel with invalid port returns error', async () => {
    const res = await cliRegistry.execute('tunnel test-agent --port=80');
    expect(res.code).toBe(1);
    expect(res.output).toMatch(/Invalid port/);
  });
});
