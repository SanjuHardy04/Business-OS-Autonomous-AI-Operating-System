export interface BadJsonBlock {
  raw: string;
  index: number;
  error: string;
}

export interface AutoFixResult {
  success: boolean;
  fixed?: string;
  fixes: string[];
}

export interface RecoveryResult {
  fixed: boolean;
  correctedText?: string;
  correctivePrompt?: string;
  appliedAutoFix: boolean;
  attempts: number;
}

export interface BadJsonRecoveryOptions {
  maxCorrectiveRetries?: number;
}

const DEFAULT_OPTIONS: Required<BadJsonRecoveryOptions> = {
  maxCorrectiveRetries: 3,
};

export function isValidJson(raw: string): boolean {
  if (!raw || !raw.trim()) return false;
  try {
    JSON.parse(raw.trim());
    return true;
  } catch {
    return false;
  }
}

function extractBraceBlocks(text: string): Array<{ raw: string; index: number }> {
  const blocks: Array<{ raw: string; index: number }> = [];
  const stack: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      stack.push(i);
    } else if (ch === '}') {
      if (stack.length > 0) {
        const start = stack.pop()!;
        if (stack.length === 0) {
          blocks.push({ raw: text.slice(start, i + 1), index: start });
        }
      }
    }
  }
  return blocks;
}

function extractBracketBlocks(text: string): Array<{ raw: string; index: number }> {
  const blocks: Array<{ raw: string; index: number }> = [];
  const stack: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '[') {
      stack.push(i);
    } else if (ch === ']') {
      if (stack.length > 0) {
        const start = stack.pop()!;
        if (stack.length === 0) {
          blocks.push({ raw: text.slice(start, i + 1), index: start });
        }
      }
    }
  }
  return blocks;
}

export function detectBadJson(text: string): BadJsonBlock[] {
  if (!text) return [];
  const blocks: BadJsonBlock[] = [];
  const seen = new Set<string>();
  const candidates: Array<{ raw: string; index: number }> = [];

  const fenceRe = /```(?:json|tool_call)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(text)) !== null) {
    const raw = match[1].trim();
    if (raw && !seen.has(raw)) {
      seen.add(raw);
      candidates.push({ raw, index: match.index });
    }
  }

  for (const c of extractBraceBlocks(text)) {
    if (!seen.has(c.raw)) {
      seen.add(c.raw);
      candidates.push(c);
    }
  }

  for (const c of extractBracketBlocks(text)) {
    if (!seen.has(c.raw) && c.raw.length > 2) {
      seen.add(c.raw);
      candidates.push(c);
    }
  }

  for (const c of candidates) {
    if (!isValidJson(c.raw)) {
      let errorMsg = 'parse error';
      try { JSON.parse(c.raw); } catch (e: any) {
        errorMsg = e?.message || 'parse error';
      }
      blocks.push({ raw: c.raw, index: c.index, error: errorMsg });
    }
  }

  return blocks;
}

export function autoFixJson(raw: string): AutoFixResult {
  const fixes: string[] = [];
  let cleaned = raw.trim();

  if (!cleaned) {
    return { success: false, fixes };
  }

  if (isValidJson(cleaned)) {
    return { success: true, fixed: cleaned, fixes: ['already valid'] };
  }

  const prev1 = cleaned;
  cleaned = stripComments(cleaned);
  if (cleaned !== prev1) fixes.push('stripped comments');

  const prev2 = cleaned;
  cleaned = fixUnquotedKeys(cleaned);
  if (cleaned !== prev2) fixes.push('fixed unquoted keys');

  const prev3 = cleaned;
  cleaned = fixSingleQuotes(cleaned);
  if (cleaned !== prev3) fixes.push('fixed single quotes');

  const prev4 = cleaned;
  cleaned = stripTrailingCommas(cleaned);
  if (cleaned !== prev4) fixes.push('stripped trailing commas');

  const prev5 = cleaned;
  cleaned = stripTrailingGarbage(cleaned);
  if (cleaned !== prev5) fixes.push('stripped trailing garbage');

  const prev6 = cleaned;
  cleaned = cleanTrailingEntries(cleaned);
  if (cleaned !== prev6) fixes.push('cleaned trailing entries');

  const prev7 = cleaned;
  cleaned = fixTruncated(cleaned);
  if (cleaned !== prev7) fixes.push('fixed truncated JSON');

  if (isValidJson(cleaned)) {
    return { success: true, fixed: cleaned, fixes };
  }

  return { success: false, fixes };
}

function stripComments(s: string): string {
  return s
    .replace(/\s*\/\/[^\n]*\n?/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
}

function fixUnquotedKeys(s: string): string {
  return s.replace(/(\{|\,)\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, (_, prefix, key) => {
    return `${prefix}"${key}":`;
  });
}

function fixSingleQuotes(s: string): string {
  let result = '';
  let i = 0;
  let inDouble = false;
  let inSingle = false;

  while (i < s.length) {
    const ch = s[i];
    const prev = i > 0 ? s[i - 1] : '';

    if (ch === '"' && prev !== '\\' && !inSingle) {
      inDouble = !inDouble;
      result += ch;
    } else if (ch === "'" && prev !== '\\' && !inDouble) {
      inSingle = !inSingle;
      result += '"';
    } else {
      result += ch;
    }
    i++;
  }

  return result;
}

function stripTrailingCommas(s: string): string {
  return s.replace(/,(\s*[}\]])/g, '$1');
}

function stripTrailingGarbage(s: string): string {
  const lastBrace = s.lastIndexOf('}');
  const lastBracket = s.lastIndexOf(']');
  const lastClose = Math.max(lastBrace, lastBracket);
  if (lastClose === -1) return s;
  return s.slice(0, Math.max(lastBrace, lastBracket) + 1);
}

function cleanTrailingEntries(s: string): string {
  const trimmed = s.trimEnd();
  const lastChar = trimmed[trimmed.length - 1];
  if (lastChar !== ':' && lastChar !== ',') return s;

  const lastColon = trimmed.lastIndexOf(':');
  const lastComma = trimmed.lastIndexOf(',');

  if (lastComma >= 0 && lastComma < lastColon) {
    const candidate = trimmed.slice(0, lastComma).trimEnd();
    if (candidate.length > 0) return candidate;
  }

  return s;
}

function fixTruncated(s: string): string {
  let fixed = s.trimEnd();

  const openBraces = (fixed.match(/\{/g) || []).length;
  const closeBraces = (fixed.match(/\}/g) || []).length;
  const openBrackets = (fixed.match(/\[/g) || []).length;
  const closeBrackets = (fixed.match(/\]/g) || []).length;

  if (openBraces > closeBraces) {
    const missing = openBraces - closeBraces;
    for (let i = 0; i < Math.min(missing, 3); i++) {
      fixed += '}';
    }
  }

  if (openBrackets > closeBrackets) {
    const missing = openBrackets - closeBrackets;
    for (let i = 0; i < Math.min(missing, 3); i++) {
      fixed += ']';
    }
  }

  return fixed;
}

export function buildCorrectivePrompt(
  raw: string,
  errorMessage: string,
  attempt: number,
): string {
  const isLast = attempt >= 3;
  const warning = isLast
    ? '\n\nThis is your LAST attempt. Respond with exactly one valid JSON object. No markdown, no code fences, no extra text.'
    : `\n\nAttempt ${attempt} of 3.`;

  return [
    'The JSON you provided was malformed and could not be parsed.',
    `Parse error: ${errorMessage}`,
    `Your raw output was: ${raw}`,
    'Please respond again with ONLY valid JSON. No markdown, no code fences.',
    warning,
  ].join('\n');
}

export async function recoverBadJson(
  text: string,
  options?: BadJsonRecoveryOptions,
): Promise<RecoveryResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const blocks = detectBadJson(text);

  if (blocks.length === 0) {
    return { fixed: true, correctedText: text, appliedAutoFix: false, attempts: 0 };
  }

  let currentText = text;
  let attempts = 0;
  let someAutoFixed = false;

  for (const block of blocks) {
    const fixResult = autoFixJson(block.raw);
    if (fixResult.success && fixResult.fixed) {
      currentText = currentText.replace(block.raw, fixResult.fixed);
      someAutoFixed = true;
    }
  }

  const remaining = detectBadJson(currentText);

  if (remaining.length === 0) {
    return {
      fixed: true,
      correctedText: currentText,
      appliedAutoFix: someAutoFixed,
      attempts,
    };
  }

  attempts = Math.min(1, opts.maxCorrectiveRetries);
  const correctivePrompt = buildCorrectivePrompt(
    remaining[0].raw,
    remaining[0].error,
    attempts,
  );

  return {
    fixed: false,
    correctivePrompt,
    appliedAutoFix: someAutoFixed,
    attempts,
  };
}
