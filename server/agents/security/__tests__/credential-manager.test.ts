import { describe, it, expect } from 'bun:test';
import { CredentialManager, maskKey, createManagerWithDefaults } from '../credential-manager';

const TEST_KEY = 'test-encryption-key-12345';

describe('maskKey', () => {
  it('masks middle of long key', () => {
    expect(maskKey('sk-ant-abcdef123456')).toBe('sk-a****3456');
  });

  it('masks short key appropriately', () => {
    expect(maskKey('abc').length).toBeGreaterThanOrEqual(5);
  });
});

describe('CredentialManager', () => {
  it('creates with custom encryption key', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.getHealth().pools).toBe(0);
  });

  it('creates with default encryption key', () => {
    const cm = new CredentialManager();
    expect(cm.getHealth().pools).toBe(0);
  });

  it('addCredential stores and masks in listing', () => {
    const cm = new CredentialManager(TEST_KEY);
    const entry = cm.addCredential('anthropic', 'sk-ant-test123');
    expect(entry.apiKey).toContain('ENCRYPTED');
    const listed = cm.listCredentials('anthropic');
    expect(listed[0].apiKey).not.toContain('test123');
    expect(listed[0].apiKey).toContain('****');
  });

  it('getCredential returns decrypted key', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('openai', 'sk-openai-test-xyz');
    const key = cm.getCredential('openai');
    expect(key).toBe('sk-openai-test-xyz');
  });

  it('getCredential returns null for missing provider', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.getCredential('nonexistent')).toBeNull();
  });

  it('getCredential returns null when all expired', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'key1', { expiresAt: Date.now() - 1000 });
    expect(cm.getCredential('test')).toBeNull();
  });

  it('skips expired credentials, returns active one', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'expired-key', { expiresAt: Date.now() - 1000 });
    cm.addCredential('test', 'active-key', { expiresAt: Date.now() + 3600000 });
    expect(cm.getCredential('test')).toBe('active-key');
  });

  it('removeCredential removes and cleans up empty pool', () => {
    const cm = new CredentialManager(TEST_KEY);
    const e = cm.addCredential('test', 'key1');
    expect(cm.removeCredential('test', e.id)).toBe(true);
    expect(cm.getCredential('test')).toBeNull();
    expect(cm.getHealth().pools).toBe(0);
  });

  it('removeCredential returns false for missing id', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.removeCredential('test', 'nonexistent')).toBe(false);
  });

  it('removeCredential returns false for missing provider', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.removeCredential('nope', 'id')).toBe(false);
  });

  it('listCredentials returns empty for missing provider', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.listCredentials('nope')).toEqual([]);
  });

  it('setPoolStrategy changes strategy', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'key1');
    expect(cm.setPoolStrategy('test', 'random')).toBe(true);
    expect(cm.getHealth().strategies['test']).toBe('random');
  });

  it('setPoolStrategy returns false for missing provider', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.setPoolStrategy('nope', 'random')).toBe(false);
  });

  it('getPoolStatus returns correct counts', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'active-key', { expiresAt: Date.now() + 3600000 });
    cm.addCredential('test', 'expired-key', { expiresAt: Date.now() - 1000 });
    const status = cm.getPoolStatus('test');
    expect(status).not.toBeNull();
    expect(status!.total).toBe(2);
    expect(status!.active).toBe(1);
    expect(status!.expired).toBe(1);
  });

  it('getPoolStatus returns null for missing', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.getPoolStatus('nope')).toBeNull();
  });

  it('rotateCredential replaces key and resets expiry', () => {
    const cm = new CredentialManager(TEST_KEY);
    const e = cm.addCredential('test', 'old-key', { expiresAt: Date.now() - 1000 });
    expect(cm.getCredential('test')).toBeNull();
    expect(cm.rotateCredential('test', e.id, 'new-key')).toBe(true);
    expect(cm.getCredential('test')).toBe('new-key');
  });

  it('rotateCredential returns false for missing', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.rotateCredential('test', 'fake-id', 'x')).toBe(false);
  });

  it('markExpired marks entry as expired', () => {
    const cm = new CredentialManager(TEST_KEY);
    const e = cm.addCredential('test', 'key1');
    expect(cm.markExpired('test', e.id)).toBe(true);
    expect(cm.getCredential('test')).toBeNull();
  });

  it('markExpired returns false for missing', () => {
    const cm = new CredentialManager(TEST_KEY);
    expect(cm.markExpired('test', 'fake')).toBe(false);
  });

  it('round-robin cycles through keys', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'key1');
    cm.addCredential('test', 'key2');
    cm.addCredential('test', 'key3');

    const results = new Set<string>();
    results.add(cm.getCredential('test')!);
    results.add(cm.getCredential('test')!);
    results.add(cm.getCredential('test')!);
    results.add(cm.getCredential('test')!);

    expect(results.size).toBeGreaterThan(1);
  });

  it('priority strategy picks lowest priority number', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.setPoolStrategy('test', 'priority');
    cm.addCredential('test', 'low-priority', { priority: 10 });
    cm.addCredential('test', 'high-priority', { priority: 1 });
    expect(cm.getCredential('test')).toBe('high-priority');
  });

  it('refreshAll returns count of refreshed', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('test', 'key1', { expiresAt: Date.now() + 60000 * 60 });
    const count = cm.refreshAll();
    expect(typeof count).toBe('number');
  });

  it('getHealth returns accurate stats', () => {
    const cm = new CredentialManager(TEST_KEY);
    cm.addCredential('anthropic', 'sk-ant-1');
    cm.addCredential('openai', 'sk-openai-1');
    const h = cm.getHealth();
    expect(h.pools).toBe(2);
    expect(h.totalCredentials).toBe(2);
    expect(h.activeCredentials).toBe(2);
  });

  it('createManagerWithDefaults returns CredentialManager', () => {
    const cm = createManagerWithDefaults(TEST_KEY);
    expect(cm).toBeInstanceOf(CredentialManager);
  });

  it('addCredential with refreshToken stores it', () => {
    const cm = new CredentialManager(TEST_KEY);
    const e = cm.addCredential('test', 'key1', { refreshToken: 'rt_abc123' });
    const listed = cm.listCredentials('test');
    expect(listed[0].refreshToken).toBeDefined();
  });
});
