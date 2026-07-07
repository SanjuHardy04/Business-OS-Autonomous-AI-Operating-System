import { randomBytes, createCipheriv, createDecipheriv } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getSubDir } from './config';

const ALGORITHM = 'aes-256-gcm';
const KEY_FILE = 'master.key';
const STORE_FILE = 'keystore.json';
const KEY_LENGTH = 32;

interface EncryptedBlob {
  iv: string;
  tag: string;
  data: string;
}

interface KeystoreData {
  [provider: string]: EncryptedBlob;
}

let masterKey: Buffer | null = null;
let cache: Record<string, string> = {};
let _keysDirOverride: string | null = null;

function keysDir(): string {
  return _keysDirOverride ?? getSubDir('keys');
}

function initMasterKey(): Buffer {
  const dir = keysDir();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const kf = join(dir, KEY_FILE);
  if (existsSync(kf)) {
    const hex = readFileSync(kf, 'utf-8').trim();
    return Buffer.from(hex, 'hex');
  }
  const key = randomBytes(KEY_LENGTH);
  writeFileSync(kf, key.toString('hex'), { mode: 0o600 });
  return key;
}

function encrypt(plaintext: string, key: Buffer): EncryptedBlob {
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), data: encrypted };
}

function decrypt(blob: EncryptedBlob, key: Buffer): string {
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(blob.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(blob.tag, 'hex'));
  let decrypted = decipher.update(blob.data, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  return decrypted;
}

function loadStore(): KeystoreData {
  const sf = join(keysDir(), STORE_FILE);
  if (!existsSync(sf)) return {};
  try {
    return JSON.parse(readFileSync(sf, 'utf-8'));
  } catch {
    return {};
  }
}

function saveStore(data: KeystoreData) {
  writeFileSync(join(keysDir(), STORE_FILE), JSON.stringify(data, null, 2), { mode: 0o600 });
}

export function initKeystore(keysDir?: string) {
  if (keysDir !== undefined) {
    _keysDirOverride = keysDir;
  }
  cache = {};
  masterKey = initMasterKey();
  const store = loadStore();
  for (const [provider, blob] of Object.entries(store)) {
    try {
      cache[provider] = decrypt(blob, masterKey);
    } catch {
      console.warn(`⚠️ Failed to decrypt key for: ${provider}`);
    }
  }
  const providers = Object.keys(cache);
  if (providers.length > 0) {
    console.log(`🔑 Loaded ${providers.length} provider key(s): ${providers.join(', ')}`);
  }
}

export function setProviderKey(provider: string, key: string) {
  if (!masterKey) throw new Error('Keystore not initialized');
  const blob = encrypt(key, masterKey);
  const store = loadStore();
  store[provider] = blob;
  saveStore(store);
  cache[provider] = key;
}

export function getProviderKey(provider: string): string | null {
  return cache[provider] ?? null;
}

export function deleteProviderKey(provider: string): boolean {
  const store = loadStore();
  if (!store[provider]) return false;
  delete store[provider];
  saveStore(store);
  delete cache[provider];
  return true;
}

export function hasProviderKey(provider: string): boolean {
  return provider in cache;
}

export function listConfiguredProviders(): string[] {
  return Object.keys(cache);
}

export function hasAnyKeys(): boolean {
  return Object.keys(cache).length > 0;
}

export function clearCache() {
  cache = {};
}
