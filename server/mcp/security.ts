export const BLOCKED_TOOL_PATTERNS = [
  'python_repl',
  'shell_exec',
  'exec_command',
  'run_script',
  'eval_expression',
  'os_command',
  'system_call',
  'subprocess_run',
  'child_process',
  'code_interpreter',
  'terminal_exec',
  'command_invoke',
  'docker_exec',
  'container_run',
  'file_write',
  'file_delete',
  'network_scan',
  'port_scan',
  'credential_read',
];

export const BLOCKED_TOOL_NAMES = [
  'eval',
  'exec',
  'system',
  'popen',
  'spawn',
  'fork',
  'shell',
  'bash',
  'sh',
  'cmd',
  'powershell',
  'wscript',
];

export const BLOCKED_CAPABILITIES = [
  'dangerous_code_execution',
  'filesystem_write_without_approval',
  'network_egress_without_policy',
];

export function isBlockedToolName(name: string): boolean {
  const lower = name.toLowerCase();
  return BLOCKED_TOOL_NAMES.some(b => lower === b || lower.startsWith(b + '_') || lower.endsWith('_' + b));
}

export function matchesBlockedPattern(name: string): string | null {
  const lower = name.toLowerCase();
  for (const pattern of BLOCKED_TOOL_PATTERNS) {
    if (lower.includes(pattern)) return pattern;
  }
  return null;
}

export function isBlockedCapability(capability: string): boolean {
  return BLOCKED_CAPABILITIES.includes(capability);
}

const PATH_TRAVERSAL_PATTERNS = [
  /\.\.[/\\]/,
  /\.\.$/,
  /^[/\\]/,
  /^(?:[A-Za-z]:)?[/\\]/,
  /\0/,
  /%00/,
];

export function hasPathTraversal(input: unknown): boolean {
  if (typeof input !== 'string') return false;
  for (const pattern of PATH_TRAVERSAL_PATTERNS) {
    if (pattern.test(input)) return true;
  }
  return false;
}

export function validateToolArgs(args: Record<string, unknown>, blockedKeys = ['command', 'code', 'script', 'cmd', 'expression', 'filePath', 'path', 'filename']): string | null {
  for (const key of blockedKeys) {
    const val = args[key];
    if (val !== undefined && val !== null) {
      if (hasPathTraversal(val)) return `Path traversal detected in argument '${key}'`;
    }
  }
  return null;
}

export const BLOCKED_CAPABILITY_DESCRIPTIONS: Record<string, string> = {
  dangerous_code_execution: 'No agent may execute arbitrary code. Tools like eval(), exec(), or runtime code interpretation are blocked.',
  filesystem_write_without_approval: 'No agent may write, modify, or delete files without explicit human approval.',
  network_egress_without_policy: 'No agent may make arbitrary network requests outside the configured allowlist.',
};
