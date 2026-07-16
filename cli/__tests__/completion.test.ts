import { describe, it, expect, beforeEach } from 'bun:test';
import { CliRegistry } from '../registry';
import { completions, renderHelp } from '../completion';
import { registerAgentCommands } from '../commands';

describe('CLI completion & help', () => {
  let reg: CliRegistry;
  beforeEach(() => {
    reg = new CliRegistry();
    registerAgentCommands(reg);
  });

  it('suggests all commands on empty input', () => {
    const r = completions(reg, '');
    expect(r.type).toBe('command');
    expect(r.suggestions).toContain('start');
    expect(r.suggestions).toContain('agents');
  });

  it('filters commands by prefix', () => {
    const r = completions(reg, 'st');
    expect(r.type).toBe('command');
    expect(r.suggestions).toEqual(['start', 'status']);
  });

  it('completes flags for a known command', () => {
    const r = completions(reg, 'start --');
    expect(r.type).toBe('flag');
    expect(r.suggestions).toContain('--agentId');
  });

  it('returns none for mid-arg', () => {
    const r = completions(reg, 'start myagent ');
    expect(r.type).toBe('none');
  });

  it('renders general help', () => {
    const out = renderHelp(reg);
    expect(out).toMatch(/available commands/);
    expect(out).toMatch(/agents/);
  });

  it('renders command-specific help', () => {
    const out = renderHelp(reg, 'start');
    expect(out).toMatch(/Usage:.*start/);
    expect(out).toMatch(/agentId/);
  });

  it('renders unknown command help', () => {
    expect(renderHelp(reg, 'ghost')).toMatch(/No help/);
  });

  it('help command outputs command list', async () => {
    const res = await reg.execute('help');
    expect(res.code).toBe(0);
    expect(res.output).toMatch(/agents/);
  });

  it('complete command outputs suggestions', async () => {
    const res = await reg.execute('complete st');
    expect(res.code).toBe(0);
    expect(res.output.split('\n')).toEqual(['start', 'status']);
  });
});
