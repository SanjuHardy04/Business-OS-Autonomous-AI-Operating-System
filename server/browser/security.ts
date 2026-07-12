const BLOCKED_PROTOCOLS = ['javascript:', 'file:', 'data:', 'blob:', 'chrome:', 'chrome-extension:', 'about:', 'mailto:', 'tel:'];

const SENSITIVE_HOST_PATTERNS = [
  /\.business-os\.local$/i,
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^169\.254\.\d+\.\d+$/,
];

const BLOCKED_IP_RANGES = [
  /^0\./,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^169\.254\./,
];

export interface UrlValidationResult {
  valid: boolean;
  error?: string;
  sanitizedUrl?: string;
}

export function validateUrl(url: string): UrlValidationResult {
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'URL must be a non-empty string' };
  }

  const trimmed = url.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'URL must be a non-empty string' };
  }

  if (trimmed.length > 8192) {
    return { valid: false, error: 'URL exceeds maximum length of 8192 characters' };
  }

  const lowerUrl = trimmed.toLowerCase();

  for (const protocol of BLOCKED_PROTOCOLS) {
    if (lowerUrl.startsWith(protocol)) {
      return { valid: false, error: `Blocked URL protocol: ${protocol}` };
    }
  }

  if (!lowerUrl.startsWith('http://') && !lowerUrl.startsWith('https://')) {
    return { valid: false, error: 'URL must use http:// or https:// protocol' };
  }

  try {
    const parsed = new URL(trimmed);

    if (parsed.hostname) {
      for (const pattern of SENSITIVE_HOST_PATTERNS) {
        if (pattern.test(parsed.hostname)) {
          return { valid: false, error: 'URL points to a blocked internal/reserved address' };
        }
      }
    }

    if (parsed.hostname) {
      const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname);
      if (isIp) {
        for (const range of BLOCKED_IP_RANGES) {
          if (range.test(parsed.hostname)) {
            return { valid: false, error: 'URL points to a blocked private IP range' };
          }
        }
      }
    }

    return { valid: true, sanitizedUrl: trimmed };
  } catch {
    return { valid: false, error: 'Invalid URL format — could not parse' };
  }
}

export function sanitizeSelector(selector: string): string {
  if (!selector || typeof selector !== 'string') {
    return '';
  }

  const trimmed = selector.trim();
  if (trimmed.length > 1000) {
    return trimmed.slice(0, 1000);
  }

  if (/^['";]/.test(trimmed)) {
    return '';
  }

  if (/^[<>]/.test(trimmed)) {
    return '';
  }

  if (/\b(password|secret|token|apikey|api_key|private_key)\b/i.test(trimmed) && /value/i.test(trimmed)) {
    return '';
  }

  return trimmed;
}

export function checkNavigationsPerMinute(
  timestamps: number[],
  maxPerMinute: number,
): { allowed: boolean; timestamps: number[] } {
  const now = Date.now();
  const windowStart = now - 60000;
  const recent = timestamps.filter(t => t > windowStart);

  if (recent.length >= maxPerMinute) {
    return { allowed: false, timestamps: recent };
  }

  recent.push(now);
  return { allowed: true, timestamps: recent };
}

export function estimateContentSize(content: string): number {
  return Buffer.byteLength(content, 'utf-8');
}

export function truncateContent(content: string, maxBytes: number): { content: string; truncated: boolean; originalBytes: number } {
  const bytes = Buffer.byteLength(content, 'utf-8');
  if (bytes <= maxBytes) {
    return { content, truncated: false, originalBytes: bytes };
  }

  let truncated = content.slice(0, maxBytes);

  while (Buffer.byteLength(truncated, 'utf-8') > maxBytes) {
    truncated = truncated.slice(0, -100);
  }

  return { content: truncated, truncated: true, originalBytes: bytes };
}
