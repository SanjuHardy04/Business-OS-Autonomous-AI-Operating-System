import { promises as dns } from 'node:dns';

export interface SSRFValidateOptions {
  allowedProtocols?: string[];
  blockPrivateIPs?: boolean;
  blockInternalHostnames?: boolean;
  allowedHostnames?: string[];
}

export interface SSRFResult {
  valid: boolean;
  url?: string;
  error?: string;
  resolvedIP?: string;
  ipBlocked?: boolean;
}

const DEFAULT_ALLOWED_PROTOCOLS = ['https:', 'http:'];

function isPrivateIPv4(ip: string): boolean {
  const octets = ip.split('.').map(Number);
  if (octets.length !== 4 || octets.some(isNaN)) return false;
  const [a, b] = octets;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const addr = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (addr === '::1' || addr === '0:0:0:0:0:0:0:1') return true;
  if (addr === '::' || addr === '0:0:0:0:0:0:0:0') return true;
  if (addr.startsWith('fc') || addr.startsWith('fd')) return true;
  const firstHextet = addr.split(':')[0];
  if (firstHextet) {
    const val = parseInt(firstHextet, 16);
    if (!isNaN(val) && val >= 0xfe80 && val <= 0xfebf) return true;
  }
  return false;
}

function isPrivateIP(ip: string): boolean {
  if (ip.includes(':')) return isPrivateIPv6(ip);
  return isPrivateIPv4(ip);
}

function isInternalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost') return true;
  if (lower === 'localhost.localdomain') return true;
  if (lower === '0.0.0.0') return true;
  if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') return true;
  if (lower === 'metadata.google.internal') return true;
  if (lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  return false;
}

function looksLikeIP(str: string): boolean {
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(str)) return true;
  if (str.includes(':')) return true;
  return false;
}

async function resolveAllIPs(hostname: string): Promise<string[]> {
  try {
    return await dns.resolve4(hostname);
  } catch {
    try {
      return await dns.resolve6(hostname);
    } catch {
      return [];
    }
  }
}

function validateURLInternal(
  urlStr: string,
  options?: SSRFValidateOptions,
): { ok: false; result: SSRFResult; parsed?: undefined } | { ok: true; result: SSRFResult; parsed: URL } {
  const opts = {
    allowedProtocols: options?.allowedProtocols ?? DEFAULT_ALLOWED_PROTOCOLS,
    blockPrivateIPs: options?.blockPrivateIPs ?? true,
    blockInternalHostnames: options?.blockInternalHostnames ?? true,
    allowedHostnames: options?.allowedHostnames ?? [],
  };

  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { ok: false, result: { valid: false, error: 'Invalid URL: could not parse' } };
  }

  if (!opts.allowedProtocols.includes(parsed.protocol)) {
    return { ok: false, result: { valid: false, error: `Protocol "${parsed.protocol}" not allowed` } };
  }

  const hostname = parsed.hostname;

  if (opts.allowedHostnames.includes(hostname)) {
    return { ok: true, result: { valid: true, url: parsed.href }, parsed };
  }

  if (opts.blockInternalHostnames && isInternalHostname(hostname)) {
    return { ok: false, result: { valid: false, error: `Hostname "${hostname}" is blocked (internal)` } };
  }

  if (looksLikeIP(hostname)) {
    const cleanHost = hostname.replace(/^\[|\]$/g, '');
    if (opts.blockPrivateIPs && isPrivateIP(cleanHost)) {
      return { ok: false, result: { valid: false, error: `IP "${hostname}" is blocked (private/reserved range)`, resolvedIP: cleanHost, ipBlocked: true } };
    }
    return { ok: true, result: { valid: true, url: parsed.href, resolvedIP: cleanHost }, parsed };
  }

  return { ok: true, result: { valid: true, url: parsed.href }, parsed };
}

export function validateUrlSync(urlStr: string, options?: SSRFValidateOptions): SSRFResult {
  return validateURLInternal(urlStr, options).result;
}

export function assertSafeUrlSync(urlStr: string, options?: SSRFValidateOptions): URL {
  const internal = validateURLInternal(urlStr, options);
  if (!internal.ok) {
    throw new Error(`SSRF check failed: ${internal.result.error}`);
  }
  return internal.parsed;
}

export async function validateUrl(urlStr: string, options?: SSRFValidateOptions): Promise<SSRFResult> {
  const internal = validateURLInternal(urlStr, options);
  if (!internal.ok) return internal.result;

  const { parsed } = internal;
  const hostname = parsed.hostname;

  if (looksLikeIP(hostname)) return internal.result;

  const opts = {
    allowedProtocols: options?.allowedProtocols ?? DEFAULT_ALLOWED_PROTOCOLS,
    blockPrivateIPs: options?.blockPrivateIPs ?? true,
    blockInternalHostnames: options?.blockInternalHostnames ?? true,
    allowedHostnames: options?.allowedHostnames ?? [],
  };

  const addresses = await resolveAllIPs(hostname);
  if (addresses.length === 0) return internal.result;

  if (opts.blockPrivateIPs) {
    const privateIP = addresses.find((addr) => isPrivateIP(addr));
    if (privateIP) {
      return { valid: false, error: `Hostname "${hostname}" resolves to private IP (${privateIP})`, resolvedIP: privateIP, ipBlocked: true };
    }
  }

  return { valid: true, url: parsed.href, resolvedIP: addresses[0] };
}

export async function assertSafeUrl(urlStr: string, options?: SSRFValidateOptions): Promise<URL> {
  const result = await validateUrl(urlStr, options);
  if (!result.valid) throw new Error(`SSRF check failed: ${result.error}`);
  return new URL(result.url!);
}
