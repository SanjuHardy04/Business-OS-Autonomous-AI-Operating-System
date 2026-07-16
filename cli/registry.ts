export interface CliCommand {
  name: string;
  description: string;
  usage: string;
  args: CliArg[];
  run: (args: Record<string, string>, flags: Record<string, boolean | string>) => Promise<CliResult> | CliResult;
}

export interface CliArg {
  name: string;
  required: boolean;
  description: string;
}

export interface CliResult {
  code: number;
  output: string;
}

export class CliRegistry {
  private commands = new Map<string, CliCommand>();

  register(cmd: CliCommand): void {
    if (!cmd.name || typeof cmd.name !== 'string') {
      throw new Error('Command must have a name');
    }
    this.commands.set(cmd.name, cmd);
  }

  has(name: string): boolean {
    return this.commands.has(name);
  }

  get(name: string): CliCommand | undefined {
    return this.commands.get(name);
  }

  list(): CliCommand[] {
    return [...this.commands.values()];
  }

  parse(input: string): { command: string; positional: string[]; flags: Record<string, boolean | string> } {
    const tokens = tokenize(input);
    if (tokens.length === 0) {
      return { command: '', positional: [], flags: {} };
    }
    const command = tokens[0];
    const positional: string[] = [];
    const flags: Record<string, boolean | string> = {};
    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.startsWith('--')) {
        const eq = t.indexOf('=');
        if (eq >= 0) {
          flags[t.slice(2, eq)] = t.slice(eq + 1);
        } else {
          flags[t.slice(2)] = true;
        }
      } else if (t.startsWith('-') && t.length > 1) {
        flags[t.slice(1)] = true;
      } else {
        positional.push(t);
      }
    }
    return { command, positional, flags };
  }

  async execute(input: string): Promise<CliResult> {
    const { command, positional, flags } = this.parse(input);
    const cmd = this.commands.get(command);
    if (!cmd) {
      return { code: 1, output: `Unknown command: ${command || '(none)'}` };
    }
    const args: Record<string, string> = {};
    cmd.args.forEach((a, idx) => {
      args[a.name] = positional[idx] ?? '';
    });
    const missing = cmd.args.filter(a => a.required && !args[a.name]);
    if (missing.length > 0) {
      return { code: 2, output: `Missing required argument: ${missing[0].name}\nUsage: ${cmd.usage}` };
    }
    return cmd.run(args, flags);
  }
}

export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

export const cliRegistry = new CliRegistry();
