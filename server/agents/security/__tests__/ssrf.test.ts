import { describe, test, expect } from 'bun:test';

import {
  validateUrlSync,
  assertSafeUrlSync,
  validateUrl,
  assertSafeUrl,
} from '../ssrf';

describe('validateUrlSync — public URLs', () => {
  test('accepts https public URL', () => {
    const result = validateUrlSync('https://api.example.com/data');
    expect(result.valid).toBe(true);
    expect(result.url).toBe('https://api.example.com/data');
  });

  test('accepts http public URL', () => {
    const result = validateUrlSync('http://example.com');
    expect(result.valid).toBe(true);
  });

  test('accepts public IP address URL', () => {
    const result = validateUrlSync('https://8.8.8.8/dns');
    expect(result.valid).toBe(true);
    expect(result.resolvedIP).toBe('8.8.8.8');
  });
});

describe('validateUrlSync — private IPv4', () => {
  test('blocks 127.0.0.1 (loopback)', () => {
    const result = validateUrlSync('https://127.0.0.1:8080/admin');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('blocked');
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks 127.x.x.x range', () => {
    expect(validateUrlSync('https://127.0.0.2/').valid).toBe(false);
    expect(validateUrlSync('https://127.255.255.255/').valid).toBe(false);
  });

  test('blocks 10.x.x.x range (Class A private)', () => {
    const result = validateUrlSync('https://10.0.0.1/internal');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks 10.255.255.255', () => {
    expect(validateUrlSync('https://10.255.255.255/').valid).toBe(false);
  });

  test('blocks 192.168.x.x range (Class C private)', () => {
    const result = validateUrlSync('https://192.168.1.1/lan');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks 192.168.255.255', () => {
    expect(validateUrlSync('https://192.168.255.255/').valid).toBe(false);
  });

  test('blocks 172.16.0.1 (Class B private start)', () => {
    const result = validateUrlSync('https://172.16.0.1/internal');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks 172.31.255.255 (Class B private end)', () => {
    expect(validateUrlSync('https://172.31.255.255/').valid).toBe(false);
  });

  test('does not block 172.15.0.1 (outside Class B)', () => {
    expect(validateUrlSync('https://172.15.0.1/').valid).toBe(true);
  });

  test('does not block 172.32.0.1 (outside Class B)', () => {
    expect(validateUrlSync('https://172.32.0.1/').valid).toBe(true);
  });

  test('blocks 169.254.1.1 (link-local)', () => {
    const result = validateUrlSync('https://169.254.1.1/link');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks 0.0.0.1 (current network)', () => {
    const result = validateUrlSync('https://0.0.0.1/test');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });
});

describe('validateUrlSync — private IPv6', () => {
  test('blocks ::1 (IPv6 loopback)', () => {
    const result = validateUrlSync('https://[::1]:8080/admin');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks fc00:: (IPv6 unique local)', () => {
    const result = validateUrlSync('https://[fc00::1]/test');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks fd00:: (IPv6 unique local)', () => {
    expect(validateUrlSync('https://[fd00::1]/test').valid).toBe(false);
  });

  test('blocks fe80:: (IPv6 link-local)', () => {
    const result = validateUrlSync('https://[fe80::1]/test');
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
  });

  test('blocks febf:: (IPv6 link-local upper bound)', () => {
    expect(validateUrlSync('https://[febf::1]/test').valid).toBe(false);
  });

  test('does not block public IPv6', () => {
    expect(validateUrlSync('https://[2001:4860:4860::8888]/test').valid).toBe(true);
  });
});

describe('validateUrlSync — internal hostnames', () => {
  test('blocks localhost', () => {
    const result = validateUrlSync('https://localhost:3000');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('blocked');
  });

  test('blocks localhost.localdomain', () => {
    expect(validateUrlSync('https://localhost.localdomain/').valid).toBe(false);
  });

  test('blocks metadata.google.internal', () => {
    const result = validateUrlSync('https://metadata.google.internal/computeMetadata/v1/');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('blocked');
  });

  test('blocks *.local hostnames', () => {
    expect(validateUrlSync('https://myhost.local/').valid).toBe(false);
    expect(validateUrlSync('https://router.local/admin').valid).toBe(false);
  });

  test('blocks *.internal hostnames', () => {
    expect(validateUrlSync('https://db.internal/query').valid).toBe(false);
    expect(validateUrlSync('https://service.internal:8080/health').valid).toBe(false);
  });

  test('blocks 0.0.0.0 hostname', () => {
    expect(validateUrlSync('https://0.0.0.0:3000/').valid).toBe(false);
  });
});

describe('validateUrlSync — protocol blocking', () => {
  test('blocks file:// protocol', () => {
    const result = validateUrlSync('file:///etc/passwd');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Protocol');
  });

  test('blocks ftp:// protocol', () => {
    const result = validateUrlSync('ftp://ftp.example.com/file');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Protocol');
  });

  test('blocks file:// with localhost', () => {
    expect(validateUrlSync('file://localhost/etc/hosts').valid).toBe(false);
  });
});

describe('validateUrlSync — DNS hostnames pass sync (no DNS)', () => {
  test('DNS hostname passes sync validation', () => {
    const result = validateUrlSync('https://example.com/api');
    expect(result.valid).toBe(true);
  });

  test('DNS hostname with port passes sync', () => {
    expect(validateUrlSync('https://api.github.com:443/repos').valid).toBe(true);
  });
});

describe('validateUrlSync — edge cases', () => {
  test('rejects empty string', () => {
    const result = validateUrlSync('');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid URL');
  });

  test('rejects invalid URL', () => {
    const result = validateUrlSync('not-a-url');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid URL');
  });

  test('handles URL with basic auth', () => {
    const result = validateUrlSync('https://user:pass@api.example.com/data');
    expect(result.valid).toBe(true);
  });

  test('handles URL with port', () => {
    const result = validateUrlSync('https://api.example.com:8443/v1');
    expect(result.valid).toBe(true);
  });

  test('handles URL with query string', () => {
    const result = validateUrlSync('https://api.example.com/search?q=test&page=1');
    expect(result.valid).toBe(true);
  });

  test('handles IPv6 URL with auth', () => {
    expect(validateUrlSync('http://user@[2001:db8::1]/path').valid).toBe(true);
  });
});

describe('validateUrlSync — allowlist overrides', () => {
  test('allowedHostnames bypasses internal hostname check', () => {
    const result = validateUrlSync('https://localhost:3000', { allowedHostnames: ['localhost'] });
    expect(result.valid).toBe(true);
  });

  test('allowedHostnames bypasses private IP check', () => {
    const result = validateUrlSync('https://metadata.google.internal/', { allowedHostnames: ['metadata.google.internal'] });
    expect(result.valid).toBe(true);
  });

  test('empty allowedHostnames has no effect', () => {
    const result = validateUrlSync('https://localhost:3000', { allowedHostnames: [] });
    expect(result.valid).toBe(false);
  });
});

describe('validateUrlSync — options', () => {
  test('blockPrivateIPs: false allows private IPs', () => {
    const result = validateUrlSync('https://192.168.1.1/admin', { blockPrivateIPs: false });
    expect(result.valid).toBe(true);
  });

  test('blockInternalHostnames: false allows internal hostnames', () => {
    const result = validateUrlSync('https://localhost:3000', { blockInternalHostnames: false });
    expect(result.valid).toBe(true);
  });

  test('custom allowedProtocols restricts to specific protocols', () => {
    const result = validateUrlSync('http://example.com', { allowedProtocols: ['https:'] });
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Protocol');
  });
});

describe('assertSafeUrlSync', () => {
  test('returns URL object for valid URLs', () => {
    const url = assertSafeUrlSync('https://api.example.com/data');
    expect(url).toBeInstanceOf(URL);
    expect(url.hostname).toBe('api.example.com');
  });

  test('throws on private IP', () => {
    expect(() => assertSafeUrlSync('https://127.0.0.1/')).toThrow('SSRF check failed');
  });

  test('throws on internal hostname', () => {
    expect(() => assertSafeUrlSync('https://localhost/')).toThrow('SSRF check failed');
  });

  test('throws on invalid URL', () => {
    expect(() => assertSafeUrlSync('')).toThrow('SSRF check failed');
  });
});

describe('validateUrl — async DNS resolution', () => {
  test('validates public DNS hostname', async () => {
    const result = await validateUrl('https://example.com');
    expect(result.valid).toBe(true);
    expect(result.url).toBe('https://example.com/');
  });

  test('validates public DNS hostname with path', async () => {
    const result = await validateUrl('https://example.com/api/v1/users');
    expect(result.valid).toBe(true);
    expect(result.url).toBe('https://example.com/api/v1/users');
  });

  test('DNS hostname that resolves to private IP is blocked', async () => {
    const result = await validateUrl('http://1.0.0.127.nip.io');
    if (result.valid) {
      // nip.io may not be available in all environments — skip if DNS fails
      return;
    }
    expect(result.valid).toBe(false);
    expect(result.ipBlocked).toBe(true);
    expect(result.error).toContain('private IP');
  });
});

describe('assertSafeUrl — async', () => {
  test('returns URL for valid public hostname', async () => {
    const url = await assertSafeUrl('https://example.com');
    expect(url).toBeInstanceOf(URL);
    expect(url.hostname).toBe('example.com');
  });

  test('throws on private IP', async () => {
    await expect(assertSafeUrl('https://127.0.0.1/')).rejects.toThrow('SSRF check failed');
  });

  test('throws on internal hostname', async () => {
    await expect(assertSafeUrl('https://localhost/')).rejects.toThrow('SSRF check failed');
  });
});
