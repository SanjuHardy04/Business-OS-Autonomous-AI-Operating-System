export interface RedactOptions {
  placeholder?: string;
  patterns?: RegExp[];
  excludePatterns?: RegExp[];
}

export interface SecretMatch {
  pattern: string;
  start: number;
  end: number;
  placeholder: string;
}

export interface RedactResult {
  text: string;
  matches: SecretMatch[];
  redactedCount: number;
}

export interface SecretPattern {
  name: string;
  regex: RegExp;
  replacement: string;
}

const DEFAULT_PLACEHOLDER_PREFIX = '[REDACTED_';
const DEFAULT_PLACEHOLDER_SUFFIX = ']';

const BUILTIN_PATTERNS: SecretPattern[] = [
  {
    name: 'ANTHROPIC_KEY',
    regex: /\bsk-ant-[a-zA-Z0-9]{32,}(?:[a-zA-Z0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}ANTHROPIC_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'ANTHROPIC_PROJECT_KEY',
    regex: /\bsk-proj-[a-zA-Z0-9]{32,}(?:[a-zA-Z0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}ANTHROPIC_PROJECT_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'NVIDIA_KEY',
    regex: /\bnvapi-[a-fA-F0-9]{32,}(?:[a-fA-F0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}NVIDIA_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'GITHUB_PAT',
    regex: /\bghp_[a-zA-Z0-9]{36,}(?:[a-zA-Z0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}GITHUB_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'GITHUB_FINE_PAT',
    regex: /\bgithub_pat_[a-zA-Z0-9]{82,}(?:[a-zA-Z0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}GITHUB_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'OPENAI_KEY',
    regex: /\bsk-(?!ant-|proj-)[a-zA-Z0-9]{20,}(?:[a-zA-Z0-9]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}OPENAI_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'JWT',
    regex: /\beyJ[a-zA-Z0-9_-]{10,}(?:\.(?:[a-zA-Z0-9_-]{10,})){1,2}\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}JWT${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'RSA_PRIVATE_KEY',
    regex: /-----BEGIN\s+RSA\s+PRIVATE\s+KEY-----[\s\S]*?-----END\s+RSA\s+PRIVATE\s+KEY-----/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}RSA_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'OPENSSH_PRIVATE_KEY',
    regex: /-----BEGIN\s+OPENSSH\s+PRIVATE\s+KEY-----[\s\S]*?-----END\s+OPENSSH\s+PRIVATE\s+KEY-----/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}SSH_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'GENERIC_PRIVATE_KEY',
    regex: /-----BEGIN\s+PRIVATE\s+KEY-----[\s\S]*?-----END\s+PRIVATE\s+KEY-----/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}PRIVATE_KEY${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'BEARER_TOKEN',
    regex: /\bBearer\s+[a-zA-Z0-9._-]{20,}(?:[a-zA-Z0-9._-]*)?\b/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}BEARER_TOKEN${DEFAULT_PLACEHOLDER_SUFFIX}`,
  },
  {
    name: 'BASIC_AUTH_URL',
    regex: /https?:\/\/[a-zA-Z0-9_.-]+:[a-zA-Z0-9_.!@#$%^&*()\-]+@/g,
    replacement: `${DEFAULT_PLACEHOLDER_PREFIX}CREDENTIAL${DEFAULT_PLACEHOLDER_SUFFIX}@`,
  },
];

export function getDefaultPatterns(): SecretPattern[] {
  return [...BUILTIN_PATTERNS];
}

const ALREADY_REDACTED_RE = /\[REDACTED_/;

function isAlreadyRedacted(text: string): boolean {
  return ALREADY_REDACTED_RE.test(text);
}

function resolvePatterns(options?: RedactOptions): SecretPattern[] {
  let patterns = BUILTIN_PATTERNS;
  if (options?.patterns) {
    const custom: SecretPattern[] = options.patterns.map((re, i) => ({
      name: `CUSTOM_${i}`,
      regex: re,
      replacement: `${DEFAULT_PLACEHOLDER_PREFIX}CUSTOM${DEFAULT_PLACEHOLDER_SUFFIX}`,
    }));
    patterns = [...patterns, ...custom];
  }
  return patterns;
}

function shouldExclude(match: string, options?: RedactOptions): boolean {
  if (!options?.excludePatterns) return false;
  return options.excludePatterns.some((re) => re.test(match));
}

export function detectSecrets(text: string, options?: RedactOptions): SecretMatch[] {
  if (!text || typeof text !== 'string') return [];

  const patterns = resolvePatterns(options);
  const matches: SecretMatch[] = [];

  for (const pattern of patterns) {
    let m: RegExpExecArray | null;
    const re = new RegExp(pattern.regex.source, pattern.regex.flags.includes('g') ? pattern.regex.flags : pattern.regex.flags + 'g');

    while ((m = re.exec(text)) !== null) {
      if (shouldExclude(m[0], options)) continue;

      matches.push({
        pattern: pattern.name,
        start: m.index,
        end: m.index + m[0].length,
        placeholder: pattern.replacement,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start);
  return deduplicateOverlapping(matches);
}

function deduplicateOverlapping(matches: SecretMatch[]): SecretMatch[] {
  if (matches.length <= 1) return matches;

  const result: SecretMatch[] = [matches[0]];
  for (let i = 1; i < matches.length; i++) {
    const last = result[result.length - 1];
    const current = matches[i];
    if (current.start >= last.start && current.start < last.end) {
      if (current.end > last.end) {
        result[result.length - 1] = current;
      }
    } else {
      result.push(current);
    }
  }
  return result;
}

export function redact(text: string, options?: RedactOptions): string {
  if (!text || typeof text !== 'string') return text;
  if (isAlreadyRedacted(text)) return text;

  const matches = detectSecrets(text, options);
  if (matches.length === 0) return text;

  let result = '';
  let lastIndex = 0;

  for (const match of matches) {
    result += text.slice(lastIndex, match.start);
    result += match.placeholder;
    lastIndex = match.end;
  }

  result += text.slice(lastIndex);
  return result;
}

export function redactAll(texts: string[], options?: RedactOptions): string[] {
  return texts.map((t) => redact(t, options));
}

export function redactWithResult(text: string, options?: RedactOptions): RedactResult {
  const matches = detectSecrets(text, options);
  if (matches.length === 0) {
    return { text, matches: [], redactedCount: 0 };
  }
  const redacted = redact(text, options);
  return { text: redacted, matches, redactedCount: matches.length };
}
