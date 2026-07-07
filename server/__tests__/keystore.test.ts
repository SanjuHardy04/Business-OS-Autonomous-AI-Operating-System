import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'bun:test';
import { join } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';

function getKeysDir(): string {
  return join(TEST_DIR, '.business-os', 'keys');
}

const TEST_DIR = '/tmp/.business-os-test-keystore';
function getStorePath(): string {
  return join(getKeysDir(), 'keystore.json');
}
function getMasterKeyPath(): string {
  return join(getKeysDir(), 'master.key');
}
const ROOT = () => join(TEST_DIR, '.business-os');

describe('Keystore', () => {

  beforeAll(() => {
    if (!existsSync(getKeysDir())) mkdirSync(getKeysDir(), { recursive: true });
  });

  beforeEach(() => {
    try { rmSync(getKeysDir(), { recursive: true, force: true }); } catch {}
    const { clearCache } = require('../keystore');
    clearCache();
  });

  afterAll(() => {
    try { rmSync(ROOT(), { recursive: true, force: true }); } catch {}
  });

  test('init then set then get round-trips correctly', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('anthropic', 'sk-ant-test123');
    expect(getProviderKey('anthropic')).toBe('sk-ant-test123');
  });

  test('get returns null for nonexistent provider', () => {
    const { initKeystore, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    expect(getProviderKey('ghost')).toBeNull();
  });

  test('delete removes a stored key', () => {
    const { initKeystore, setProviderKey, getProviderKey, deleteProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('openai', 'sk-openai-test');
    expect(deleteProviderKey('openai')).toBeTrue();
    expect(getProviderKey('openai')).toBeNull();
  });

  test('delete returns false for nonexistent provider', () => {
    const { initKeystore, deleteProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    expect(deleteProviderKey('nobody')).toBeFalse();
  });

  test('hasProviderKey returns correct boolean', () => {
    const { initKeystore, setProviderKey, deleteProviderKey, hasProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    expect(hasProviderKey('gemini')).toBeFalse();
    setProviderKey('gemini', 'AIza-test');
    expect(hasProviderKey('gemini')).toBeTrue();
    deleteProviderKey('gemini');
    expect(hasProviderKey('gemini')).toBeFalse();
  });

  test('listConfiguredProviders returns all stored providers', () => {
    const { initKeystore, setProviderKey, listConfiguredProviders } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('a', 'key-a');
    setProviderKey('b', 'key-b');
    setProviderKey('c', 'key-c');
    const list = listConfiguredProviders();
    expect(list.sort()).toEqual(['a', 'b', 'c']);
  });

  test('hasAnyKeys reflects cached state', () => {
    const { initKeystore, setProviderKey, deleteProviderKey, hasAnyKeys } = require('../keystore');
    initKeystore(getKeysDir());
    expect(hasAnyKeys()).toBeFalse();
    setProviderKey('one', 'key-one');
    expect(hasAnyKeys()).toBeTrue();
    deleteProviderKey('one');
    expect(hasAnyKeys()).toBeFalse();
  });

  test('clearCache removes in-memory keys', () => {
    const { initKeystore, setProviderKey, getProviderKey, clearCache } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('temp', 'temp-key');
    expect(getProviderKey('temp')).toBe('temp-key');
    clearCache();
    expect(getProviderKey('temp')).toBeNull();
  });

  test('keys persist across re-initialization (survives restart)', () => {
    const mod = require('../keystore');
    mod.initKeystore(getKeysDir());
    mod.setProviderKey('persist', 'persist-value');
    mod.setProviderKey('persist2', 'persist-value-2');
    mod.clearCache();
    mod.initKeystore(getKeysDir());
    expect(mod.getProviderKey('persist')).toBe('persist-value');
    expect(mod.getProviderKey('persist2')).toBe('persist-value-2');
  });

  test('overwriting a provider key updates the value', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('updatable', 'old-value');
    setProviderKey('updatable', 'new-value');
    expect(getProviderKey('updatable')).toBe('new-value');
  });

  test('multiple providers all retrievable', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    const keys = { one: 'k1', two: 'k2', three: 'k3', four: 'k4', five: 'k5' };
    for (const [p, k] of Object.entries(keys)) setProviderKey(p, k);
    for (const [p, k] of Object.entries(keys)) expect(getProviderKey(p)).toBe(k);
  });

  test('handles very long API keys', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    const longKey = 'x'.repeat(2000);
    setProviderKey('long', longKey);
    expect(getProviderKey('long')).toBe(longKey);
  });

  test('handles special characters in keys', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    const special = 'sk-$%^&*()_+={}[]|\\:;"\'<>,.?/~`\n\t';
    setProviderKey('special', special);
    expect(getProviderKey('special')).toBe(special);
  });

  test('handles empty string key', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('empty', '');
    expect(getProviderKey('empty')).toBe('');
  });

  test('initKeystore with empty dir does not crash', () => {
    const { initKeystore, hasAnyKeys } = require('../keystore');
    initKeystore(getKeysDir());
    expect(hasAnyKeys()).toBeFalse();
  });

  test('initKeystore with corrupted JSON store does not crash', () => {
    mkdirSync(getKeysDir(), { recursive: true });
    writeFileSync(getStorePath(), '{corrupted json!!!', 'utf-8');
    const { initKeystore, hasAnyKeys } = require('../keystore');
    initKeystore(getKeysDir());
    expect(hasAnyKeys()).toBeFalse();
  });

  test('initKeystore with valid JSON but corrupted encrypted data warns and skips', () => {
    const { initKeystore, setProviderKey, getProviderKey } = require('../keystore');
    initKeystore(getKeysDir());
    setProviderKey('valid', 'valid-key');
    const storePath = getStorePath();
    const store = JSON.parse(readFileSync(storePath, 'utf-8'));
    store.corrupted = { iv: 'bad', tag: 'bad', data: 'bad' };
    writeFileSync(storePath, JSON.stringify(store, null, 2), 'utf-8');
    const mod2 = require('../keystore');
    mod2.clearCache();
    mod2.initKeystore(getKeysDir());
    expect(mod2.getProviderKey('valid')).toBe('valid-key');
    expect(mod2.getProviderKey('corrupted')).toBeNull();
  });

  test('getProviderKey returns null for any key before set', () => {
    const { getProviderKey } = require('../keystore');
    expect(getProviderKey('anything')).toBeNull();
    expect(getProviderKey('')).toBeNull();
    expect(getProviderKey('anthropic')).toBeNull();
  });

});
