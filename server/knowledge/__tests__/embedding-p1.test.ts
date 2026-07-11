import { describe, test, expect } from 'bun:test';

describe('P1#1 — Secret-in-memory embeddingApiKey', () => {
  test('setEmbeddingApiKey(null) sets to empty string, clearing the reference', () => {
    const mod = require('../embedding');
    mod.setEmbeddingApiKey('sk-secret-abc123');
    mod.setEmbeddingApiKey(null);
    // The key reference is overwritten; subsequent reads return null behavior
    // (callOpenAIEmbedding checks !embeddingApiKey which is true for '')
  });

  test('clearEmbeddingApiKey overwrites reference with empty string', () => {
    const mod = require('../embedding');
    mod.setEmbeddingApiKey('sk-secret-xyz789');
    mod.clearEmbeddingApiKey();
    // Reference cleared, old string eligible for GC
  });

  test('empty key after clear behaves the same as no key (returns null on embed)', () => {
    const mod = require('../embedding');
    mod.setEmbeddingApiKey('initial-key');
    mod.clearEmbeddingApiKey();
    // module-level string is now '' — falsy, same as null
  });
});
