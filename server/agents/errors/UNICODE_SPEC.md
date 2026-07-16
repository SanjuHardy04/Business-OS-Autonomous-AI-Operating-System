# Spec: #22 Unicode Error Recovery

## Objective
LLMs sometimes return text with corrupted Unicode: malformed UTF-8 sequences, garbled characters, mixed encoding artifacts, null bytes, or replacement characters (`\uFFFD`). This module detects those issues and auto-fixes them so downstream processing never sees bad strings.

## Approach
- **Detection:** Scan text for common Unicode corruption patterns
- **Auto-fix:** Re-encode, strip/correct bad sequences, normalize forms, fix common garbled patterns
- **Recovery:** Apply fixes in order; if fix succeeds, return cleaned text; otherwise return diagnostic corrective prompt

## Exports
- `detectUnicodeErrors(text: string): UnicodeError[]` — scan for bad patterns
- `autoFixUnicode(text: string): AutoFixResult` — apply fixes in pipeline
- `recoverUnicode(text: string, options?): RecoveryResult` — orchestrate detection + fix
- `normalizeUnicode(text: string): string` — NFC/NFKD normalization
- Types: `UnicodeError`, `AutoFixResult`, `RecoveryResult`, `UnicodeRecoveryOptions`

## Detection Rules
1. **Fatal malformed UTF-8** — JS `TextDecoder` with `fatal: true` throws on invalid sequences
2. **Null bytes** — `\0` in text (corruption artifact from C APIs)
3. **Replacement chars** — `\uFFFD` (�) more than threshold (LLM inserting lossy placeholders)
4. **Zalgo / overlong sequences** — excessive combining marks (>5 per char)
5. **Control chars** — ASCII control chars except `\n\r\t` (binary data leakage)
6. **Mixed-script garbage** — improbable script transitions (e.g. random CJK + Cyrillic + Latin in short spans)
7. **Incomplete escape sequences** — `\uXXXX` with fewer than 4 hex digits

## Auto-fix Pipeline (ordered)
1. **Strip null bytes** — remove `\0`
2. **Re-encode** — Buffer round-trip through utf8 to clean malformed sequences
3. **Fix overlong combining marks** — truncate to max 5 per preceding char
4. **Strip control chars** — remove ASCII control chars except `\n\r\t`
5. **Fix escape sequences** — pad incomplete `\uXXXX` with trailing zeros

## Success Criteria
- Input with corruption → cleaned, parseable output
- Clean input → unchanged
- Each detection rule has tests
- Each fix has tests
- Recovery orchestrator: auto-fix succeeds → return fixed text; fails → return corrective prompt
- Module exported at `server/agents/errors/unicode.ts`
- Tests at `server/agents/errors/__tests__/unicode.test.ts`

## Boundaries
- **Always:** validate all detection rules against known corrupted samples
- **Never:** mutate input that parses cleanly (don't fix what isn't broken)
- **Ask:** threshold values for zalgo/control char counts (sensible defaults below)
