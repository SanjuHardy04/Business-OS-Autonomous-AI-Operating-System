# Spec: #32 SSRF Prevention

## Objective
Validate every network call destination before fetching. Prevent Server-Side Request Forgery attacks by blocking private IPs, internal hostnames, and forbidden protocols. Provide functions to validate URLs and assert they're safe to fetch.

## API

```typescript
export function validateUrl(url: string, options?: SSRFValidateOptions): SSRFResult
export function assertSafeUrl(url: string, options?: SSRFValidateOptions): URL
export function validateUrlSync(url: string, options?: SSRFValidateOptions): SSRFResult
export function assertSafeUrlSync(url: string, options?: SSRFValidateOptions): URL
```

### Interfaces

```typescript
interface SSRFValidateOptions {
  allowedProtocols?: string[];    // Default: ['https:', 'http:']
  blockPrivateIPs?: boolean;      // Default: true
  blockInternalHostnames?: boolean; // Default: true
  allowedHostnames?: string[];    // Hostnames to always allow (e.g., 'api.example.com')
}

interface SSRFResult {
  valid: boolean;
  url?: string;                   // Normalized URL string
  error?: string;                 // Error message if invalid
  resolvedIP?: string;            // First resolved IP if DNS lookup
  ipBlocked?: boolean;            // True if IP was in private range
}
```

## Validation Pipeline

```
Input URL string
    │
    ├── 1. Parse URL → throw if invalid
    │
    ├── 2. Protocol check → reject non-http/https
    │
    ├── 3. Hostname check
    │   ├── Block internal (localhost, 0.0.0.0, [::], *.local, etc.)
    │   └── Allow if in allowedHostnames
    │
    ├── 4. IP resolution (sync: from hostname pattern; async: DNS lookup)
    │   ├── If hostname is already IP → check ranges directly
    │   └── If hostname is DNS → resolve A/AAAA records
    │
    └── 5. Private IP check → block if in private range
```

## Private IP Ranges to Block

| Range | Description |
|-------|-------------|
| `127.0.0.0/8` | Loopback (localhost) |
| `10.0.0.0/8` | Private network (Class A) |
| `172.16.0.0/12` | Private network (Class B) |
| `192.168.0.0/16` | Private network (Class C) |
| `169.254.0.0/16` | Link-local |
| `0.0.0.0/8` | Current network |
| `::1/128` | IPv6 loopback |
| `fc00::/7` | IPv6 unique local |
| `fe80::/10` | IPv6 link-local |
| `::/128` | IPv6 unspecified |

## Internal Hostnames to Block

- `localhost`, `localhost.localdomain`
- `0.0.0.0`
- `[::]`, `[0:0:0:0:0:0:0:1]`
- `*.local`, `*.internal`
- `metadata.google.internal`, `169.254.169.254` (cloud metadata)

## Edge Cases

- URL with basic auth (`https://user:pass@host`) — validate the host, not the credentials
- URL with port (`https://host:8080/path`) — validate the host
- URL with IPv6 literal (`https://[::1]:8080/path`) — parse and validate
- DNS with multiple A records — block if ANY resolved IP is private
- DNS rebinding — use sync mode (no DNS) or document the TOCTOU gap
- Relative URLs — reject (must be absolute)
- Empty/invalid URLs — reject

## Testing Strategy
- 25+ tests covering: valid URLs, private IPs, internal hostnames, IPv6, DNS resolution, protocol blocking, custom allowlists, edge cases

## Success Criteria
- [ ] All private IP ranges detected and blocked
- [ ] All internal hostnames detected and blocked
- [ ] Non-http/https protocols rejected
- [ ] Custom allowlists work
- [ ] DNS resolution blocks if ANY resolved IP is private
- [ ] 25+ tests passing
- [ ] Zero regressions
