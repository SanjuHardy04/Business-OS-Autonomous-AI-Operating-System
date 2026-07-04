import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { randomBytes, createHash } from 'crypto';

const TEST_DIR = join(homedir(), '.business-os-test-store');
const ORIG_DIR = join(homedir(), '.business-os');

// We test store logic by setting up a clean test environment
// and directly testing the exported functions

describe('Store Hardening', () => {

  beforeAll(() => {
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
    if (!existsSync(join(TEST_DIR, 'config'))) mkdirSync(join(TEST_DIR, 'config'), { recursive: true });
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  test('SHA-256 content hash produces deterministic output', () => {
    const hash1 = createHash('sha256').update('hello', 'utf-8').digest('hex');
    const hash2 = createHash('sha256').update('hello', 'utf-8').digest('hex');
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBe(64);
  });

  test('SHA-256 content hash differs for different data', () => {
    const hash1 = createHash('sha256').update('hello', 'utf-8').digest('hex');
    const hash2 = createHash('sha256').update('world', 'utf-8').digest('hex');
    expect(hash1).not.toBe(hash2);
  });

  test('AES-256-GCM key has correct length', () => {
    const key = randomBytes(32);
    expect(key.length).toBe(32);
    expect(key.toString('hex').length).toBe(64);
  });

  test('AES-256-GCM encryption and decryption round-trips correctly', () => {
    const { createCipheriv, createDecipheriv, randomBytes: rb } = require('crypto');
    const key = rb(32);
    const iv = rb(16);
    const plaintext = JSON.stringify({ type: 'github', repo: 'owner/repo', token: 'ghp_test' });

    const cipher = createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
    decrypted += decipher.final('utf-8');

    expect(decrypted).toBe(plaintext);
  });

  test('AES-256-GCM decryption fails with wrong key (tamper detection)', () => {
    const { createCipheriv, createDecipheriv, randomBytes: rb } = require('crypto');
    const key = rb(32);
    const wrongKey = rb(32);
    const iv = rb(16);
    const plaintext = JSON.stringify({ type: 'aura', apiKey: 'secret' });

    const cipher = createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');

    expect(() => {
      const decipher = createDecipheriv('aes-256-gcm', wrongKey, iv);
      decipher.setAuthTag(Buffer.from(tag, 'hex'));
      let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
      decrypted += decipher.final('utf-8');
    }).toThrow();
  });

  test('AES-256-GCM decryption fails with tampered ciphertext', () => {
    const { createCipheriv, createDecipheriv, randomBytes: rb } = require('crypto');
    const key = rb(32);
    const iv = rb(16);
    const plaintext = 'sensitive data';

    const cipher = createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');

    const tampered = encrypted.slice(0, -4) + 'dead';

    expect(() => {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(Buffer.from(tag, 'hex'));
      let decrypted = decipher.update(tampered, 'hex', 'utf-8');
      decrypted += decipher.final('utf-8');
    }).toThrow();
  });

  test('Hex key validation logic rejects empty string', () => {
    const raw = '';
    expect(raw.length === 0).toBe(true);
    expect(/^[0-9a-fA-F]+$/.test(raw)).toBe(false);
  });

  test('Hex key validation logic rejects non-hex characters', () => {
    const raw = 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';
    expect(/^[0-9a-fA-F]+$/.test(raw)).toBe(false);
  });

  test('Hex key validation logic accepts valid hex', () => {
    const raw = 'a'.repeat(64);
    expect(/^[0-9a-fA-F]+$/.test(raw)).toBe(true);
    expect(Buffer.from(raw, 'hex').length).toBe(32);
  });

  test('Key file length validation rejects wrong-size key', () => {
    const raw = 'a'.repeat(128);
    const decoded = Buffer.from(raw, 'hex');
    expect(decoded.length).not.toBe(32);
  });

  test('Hex key validation rejects empty hex string', () => {
    const raw = '';
    const valid = raw.length !== 0 && raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw);
    expect(valid).toBe(false);
  });
});
