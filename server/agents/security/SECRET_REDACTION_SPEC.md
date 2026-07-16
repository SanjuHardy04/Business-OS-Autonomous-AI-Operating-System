# Spec: #31 Secret Redaction

## Objective
Auto-redact secrets from strings (logs, CLI output, debug dumps) so no API keys, tokens, or private keys leak through agent output. Provide a function that scans text and replaces matched secrets with safe placeholders.

## Patterns to Redact
| Pattern | Match | Replacement |
|---------|-------|-------------|
| Anthropic API keys | `sk-ant-` followed by 32+ alphanumeric chars | `[REDACTED_ANTHROPIC_KEY]` |
| Anthropic project keys | `sk-proj-` followed by 32+ chars | `[REDACTED_ANTHROPIC_PROJECT_KEY]` |
| NVIDIA API keys | `nvapi-` followed by 32+ hex chars | `[REDACTED_NVIDIA_KEY]` |
| GitHub PAT | `ghp_` followed by 36+ alphanumeric chars | `[REDACTED_GITHUB_KEY]` |
| GitHub fine-grained PAT | `github_pat_` followed by 82+ chars | `[REDACTED_GITHUB_KEY]` |
| OpenAI keys | `sk-` prefix (not ant/proj) followed by 20+ chars | `[REDACTED_OPENAI_KEY]` |
| JWT tokens | `eyJ` prefix (base64url-encoded JWT header) | `[REDACTED_JWT]` |
| RSA private keys | `-----BEGIN RSA PRIVATE KEY-----` blocks | `[REDACTED_RSA_KEY]` |
| SSH private keys | `-----BEGIN OPENSSH PRIVATE KEY-----` blocks | `[REDACTED_SSH_KEY]` |
| Generic PEM private keys | `-----BEGIN PRIVATE KEY-----` blocks | `[REDACTED_PRIVATE_KEY]` |
| Bearer tokens in headers | `Bearer ` followed by token-like value | `[REDACTED_BEARER_TOKEN]` |
| Basic auth in URLs | `https://user:pass@host` | `[REDACTED_CREDENTIAL]` |

## API

```typescript
export function redact(text: string, options?: RedactOptions): string
export function redactAll(texts: string[], options?: RedactOptions): string[]
export function detectSecrets(text: string, options?: RedactOptions): SecretMatch[]
```

### Interfaces
```typescript
interface RedactOptions {
  placeholder?: string;           // Custom placeholder prefix (default: '[REDACTED_')
  patterns?: RegExp[];            // Custom patterns to add
  excludePatterns?: RegExp[];     // Patterns to skip
}

interface SecretMatch {
  pattern: string;                // Name of the matched pattern
  start: number;                  // Start index in original text
  end: number;                    // End index in original text
  placeholder: string;            // Replacement text used
}
```

### RedactResult
```typescript
interface RedactResult {
  text: string;
  matches: SecretMatch[];
  redactedCount: number;
}
```

- `redact()` — Single string, returns redacted text
- `redactAll()` — Batch process, returns redacted strings
- `detectSecrets()` — No-op scan, returns matched locations without modifying

## Edge Cases
- Nested/overlapping matches (JWT inside URL param) — longest match wins
- Already redacted text — skip if text contains `[REDACTED_`
- Empty string — return as-is
- Unicode text around secrets — preserve surrounding text
- Multiline PEM blocks — match across line breaks
- Partial/incomplete matches — minimum length thresholds prevent false positives
- Performance: single pass, O(n) with all patterns combined via `|`

## Testing Strategy
- 25+ tests covering all 12 pattern types
- Edge cases: empty string, unicode, multiline, overlapping, already redacted, partial secrets, custom patterns
- Batch redactAll test
- detectSecrets returns correct positions

## Success Criteria
- [ ] All 12 secret patterns detected and redacted
- [ ] No false positives on similar-looking non-secret text
- [ ] All edge cases handled
- [ ] 25+ tests passing
- [ ] Zero regressions on existing tests
