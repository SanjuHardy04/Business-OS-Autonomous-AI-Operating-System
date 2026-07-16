import type { CliRegistry } from './registry';

export interface CompletionResult {
  type: 'command' | 'flag' | 'none';
  suggestions: string[];
}

export function completions(registry: CliRegistry, input: string): CompletionResult {
  const trimmed = input.replace(/^\s+/, '');
  if (trimmed.length === 0) {
    return { type: 'command', suggestions: registry.list().map(c => c.name).sort() };
  }
  const tokens = trimmed.split(/\s+/);
  const last = tokens[tokens.length - 1];

  if (last.startsWith('-')) {
    const cmd = registry.get(tokens[0]);
    const flagNames = (cmd?.args ?? []).map(a => `--${a.name}`);
    return { type: 'flag', suggestions: flagNames.filter(f => f.startsWith(last)) };
  }

  if (tokens.length === 1 && !trimmed.endsWith(' ')) {
    const prefix = tokens[0].toLowerCase();
    const names = registry.list().map(c => c.name).sort();
    return { type: 'command', suggestions: names.filter(n => n.startsWith(prefix)) };
  }

  return { type: 'none', suggestions: [] };
}

export function renderHelp(registry: CliRegistry, commandName?: string): string {
  if (commandName) {
    const cmd = registry.get(commandName);
    if (!cmd) return `No help available for "${commandName}"`;
    const args = cmd.args.map(a => (a.required ? `<${a.name}>` : `[${a.name}]`)).join(' ');
    return [
      `Command: ${cmd.name}`,
      `Usage:   aethos ${cmd.name} ${args}`.trimEnd(),
      `Desc:    ${cmd.description}`,
    ].join('\n');
  }
  const lines = ['AethOS CLI — available commands:'];
  for (const c of registry.list().sort((a, b) => a.name.localeCompare(b.name))) {
    lines.push(`  ${c.name.padEnd(12)} ${c.description}`);
  }
  return lines.join('\n');
}
