import { redact } from './redact';

export interface RunnerValidationOptions {
  checkShellInjection?: boolean;
  checkNUL?: boolean;
}

export interface RunnerValidationResult {
  valid: boolean;
  error?: string;
}

const SANDBOX_NAME_RE = /^[a-zA-Z0-9_-]+$/;
const SHELL_METACHARACTERS_RE = /[;&|`$(){}<>!#~*\n\r\t]/;
const COMMAND_NAME_RE = /^[a-zA-Z0-9_\/.-]+$/;

export function rejectNUL(input: string): void {
  if (input.includes('\x00')) {
    const pos = input.indexOf('\x00');
    const ctx = input.slice(Math.max(0, pos - 10), pos + 10);
    throw new Error(`NUL byte at position ${pos} near "${ctx}"`);
  }
}

export function quoteShellArg(arg: string): string {
  if (!arg) return "''";
  return `'${arg.replace(/'/g, "'\\''")}'`;
}

export function quoteShellArgs(args: string[]): string {
  return args.map(quoteShellArg).join(' ');
}

export function buildShellCommand(command: string, args: string[]): string {
  if (!COMMAND_NAME_RE.test(command)) {
    throw new Error(`Invalid command name "${command}"`);
  }
  const quotedArgs = quoteShellArgs(args);
  return quotedArgs ? `${command} ${quotedArgs}` : command;
}

export function validateSandboxName(name: string): string {
  if (!name || typeof name !== 'string') {
    throw new Error('Sandbox name is required');
  }
  if (!SANDBOX_NAME_RE.test(name)) {
    throw new Error(`Invalid sandbox name "${name}" — only letters, numbers, underscores, and hyphens allowed`);
  }
  return name;
}

export function sanitizeOutput(output: string): string {
  if (!output || typeof output !== 'string') return output;
  return redact(output);
}

export function detectShellInjection(input: string): boolean {
  return SHELL_METACHARACTERS_RE.test(input);
}

export function validateRunnerInput(input: unknown, options?: RunnerValidationOptions): RunnerValidationResult {
  const opts = {
    checkShellInjection: options?.checkShellInjection ?? true,
    checkNUL: options?.checkNUL ?? true,
  };

  if (input === null || input === undefined) {
    return { valid: false, error: 'Input is required' };
  }

  if (typeof input !== 'string') {
    return { valid: false, error: 'Input must be a string' };
  }

  if (opts.checkNUL && input.includes('\x00')) {
    return { valid: false, error: 'Input contains NUL bytes' };
  }

  if (opts.checkShellInjection && SHELL_METACHARACTERS_RE.test(input)) {
    return { valid: false, error: 'Input contains shell metacharacters' };
  }

  return { valid: true };
}
