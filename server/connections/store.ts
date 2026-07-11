import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'crypto';
import { existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, unlinkSync } from 'fs';
import { join, basename } from 'path';
import { getSubDir } from '../config';
import { logger } from '../observability/logger';
import type { ConnectionType, ConnectionConfig, ConnectionResult } from './types';
import { CONNECTION_TYPES, ConnectionConfigSchema, ConnectionResultSchema } from './types';

const ALGORITHM = 'aes-256-gcm';
const CONNECTIONS_FILE = 'connections.json';
const RESULTS_FILE = 'connections-results.json';
const KEY_LENGTH = 32;
const KEY_FILE = 'connections.key';
const MAX_RESULTS_AGE_MS = 5 * 60 * 1000;
const MAX_BODY_BYTES = 100 * 1024;

interface EncryptedBlob {
  iv: string;
  tag: string;
  data: string;
  hash?: string;
}

interface ConnectionsData {
  [type: string]: EncryptedBlob;
}

interface StoreOpLog {
  ts: string;
  op: 'set' | 'delete' | 'recover' | 'init';
  type: string;
  ok: boolean;
  error?: string;
}

let masterKey: Buffer | null = null;
let cache: Record<string, ConnectionConfig> = {};
let resultsCache: Record<string, ConnectionResult> = {};
let lastResultsPersist: number = 0;
let writeLock: Promise<void> = Promise.resolve();
let lastOpLog: StoreOpLog[] = [];

function storeDir(): string {
  return getSubDir('config');
}

function hexSafe(buf: Buffer): string {
  return buf.toString('hex');
}

function contentHash(data: string): string {
  return createHash('sha256').update(data, 'utf-8').digest('hex');
}

function logOp(op: StoreOpLog) {
  lastOpLog.push(op);
  if (lastOpLog.length > 50) lastOpLog.shift();
  logger.info('CONN-STORE', `${op.op} ${op.type} — ${op.ok ? 'OK' : 'FAIL'}${op.error ? ': ' + op.error : ''}`);
}

export function getOpLog(): StoreOpLog[] {
  return [...lastOpLog];
}

function initMasterKey(): Buffer {
  const kf = join(storeDir(), KEY_FILE);
  if (existsSync(kf)) {
    const raw = readFileSync(kf, 'utf-8').trim();
    if (!raw || raw.length === 0) {
      throw new Error(`Key file ${kf} is empty — delete it to regenerate or restore from backup`);
    }
    if (!/^[0-9a-fA-F]+$/.test(raw)) {
      throw new Error(`Key file ${kf} contains invalid hex characters — expected 32-byte hex key`);
    }
    const decoded = Buffer.from(raw, 'hex');
    if (decoded.length !== KEY_LENGTH) {
      throw new Error(`Key file ${kf} has wrong length: got ${decoded.length} bytes, expected ${KEY_LENGTH}`);
    }
    return decoded;
  }
  const key = randomBytes(KEY_LENGTH);
  writeFileSync(kf, hexSafe(key), { mode: 0o600 });
  const verify = readFileSync(kf, 'utf-8').trim();
  if (!verify || hexSafe(key) !== verify) {
    throw new Error('Write-verify failed for key file — disk may be failing');
  }
  logger.info('CONN-STORE', `Created new encryption key at ${kf}`);
  return key;
}

function encrypt(plaintext: string, key: Buffer): EncryptedBlob {
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { iv: hexSafe(iv), tag: cipher.getAuthTag().toString('hex'), data: encrypted, hash: contentHash(plaintext) };
}

function decrypt(blob: EncryptedBlob, key: Buffer): string {
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(blob.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(blob.tag, 'hex'));
  let decrypted = decipher.update(blob.data, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  if (blob.hash && contentHash(decrypted) !== blob.hash) {
    logger.warn('CONN-STORE', 'Integrity check FAILED — content hash mismatch');
  }
  return decrypted;
}

function acquireWriteLock(): Promise<() => void> {
  let release: () => void;
  const prev = writeLock;
  writeLock = new Promise<void>(resolve => { release = resolve; });
  return prev.then(() => release!);
}

function loadStore(): ConnectionsData {
  const sf = join(storeDir(), CONNECTIONS_FILE);
  if (!existsSync(sf)) return {};
  try {
    return JSON.parse(readFileSync(sf, 'utf-8'));
  } catch {
    logger.warn('CONN-STORE', 'Corrupt store file — trying backup');
    const bak = sf + '.bak';
    if (existsSync(bak)) {
      try {
        const data = JSON.parse(readFileSync(bak, 'utf-8'));
        const corrupt = sf + '.corrupt.' + Date.now();
        try { copyFileSync(sf, corrupt); } catch { logger.warn('CONN-STORE', 'Failed to save corrupt original'); }
        logger.warn('CONN-STORE', `Recovered from backup, saved corrupt original as ${corrupt}`);
        return data;
      } catch { logger.warn('CONN-STORE', 'Backup file also corrupt'); }
    }
    return {};
  }
}

function saveStore(data: ConnectionsData) {
  const fp = join(storeDir(), CONNECTIONS_FILE);
  const tmp = fp + '.tmp';
  const serialized = JSON.stringify(data);
  writeFileSync(tmp, serialized);
  const written = readFileSync(tmp, 'utf-8');
  if (contentHash(written) !== contentHash(serialized)) {
    throw new Error('Write-verify failed for store file — disk may be failing');
  }
  renameSync(tmp, fp);
}

function saveWithBackup(fp: string, data: string) {
  if (existsSync(fp)) {
    const bak = fp + '.bak';
    try { copyFileSync(fp, bak); } catch { logger.warn('CONN-STORE', 'Failed to create backup copy'); }
  }
  const tmp = fp + '.tmp';
  writeFileSync(tmp, data);
  const written = readFileSync(tmp, 'utf-8');
  if (contentHash(written) !== contentHash(data)) {
    throw new Error('Write-verify failed — disk may be failing');
  }
  try { unlinkSync(fp); } catch { logger.warn('CONN-STORE', 'Failed to remove old file'); }
  renameSync(tmp, fp);
}

function safeReadJson<T>(fp: string, fallback: T): T {
  try {
    if (!existsSync(fp)) return fallback;
    return JSON.parse(readFileSync(fp, 'utf-8'));
  } catch {
    const bak = fp + '.bak';
    if (existsSync(bak)) {
      try {
        const data = JSON.parse(readFileSync(bak, 'utf-8'));
        const corrupt = fp + '.corrupt.' + Date.now();
        try { copyFileSync(fp, corrupt); } catch { logger.warn('CONN-STORE', 'Failed to save corrupt file'); }
        logger.warn('CONN-STORE', `Recovered ${basename(fp)} from backup`);
        return data;
      } catch { logger.warn('CONN-STORE', 'Backup also corrupt'); }
    }
    return fallback;
  }
}

function validateConfig(raw: unknown): ConnectionConfig | null {
  const result = ConnectionConfigSchema.safeParse(raw);
  if (result.success) return result.data;
  logger.warn('CONN-STORE', `Schema validation failed: ${result.error.issues.map(i => i.path.join('.') + ': ' + i.message).join('; ')}`);
  return null;
}

function validateResult(raw: unknown): ConnectionResult | null {
  const result = ConnectionResultSchema.safeParse(raw);
  if (result.success) return result.data;
  return null;
}

export function initConnectionsStore() {
  try {
    masterKey = initMasterKey();
  } catch (e: any) {
    logger.error('CONN-STORE', `Fatal: ${e.message}`);
    return;
  }
  // Zero previous cache before loading
  for (const type of Object.keys(cache)) {
    cache[type] = {} as ConnectionConfig;
  }
  cache = {};
  const store = loadStore();
  let loaded = 0;
  let failed = 0;
  for (const [type, blob] of Object.entries(store)) {
    try {
      const plaintext = decrypt(blob, masterKey);
      const parsed = JSON.parse(plaintext);
      const validated = validateConfig(parsed);
      if (validated) {
        cache[type] = validated;
        loaded++;
      } else {
        failed++;
        logOp({ ts: new Date().toISOString(), op: 'init', type, ok: false, error: 'Schema validation failed' });
      }
    } catch (e: any) {
      failed++;
      logOp({ ts: new Date().toISOString(), op: 'init', type, ok: false, error: e?.message || 'Decrypt failed' });
      logger.warn('CONN-STORE', `Failed to decrypt/validate connection: ${type} — ${e?.message}`);
    }
  }
  resultsCache = safeReadJson(join(storeDir(), RESULTS_FILE), {}) as Record<string, ConnectionResult>;
  for (const [type, raw] of Object.entries(resultsCache)) {
    const validated = validateResult(raw);
    if (!validated) {
      delete resultsCache[type];
      logger.warn('CONN-STORE', `Removed invalid result from cache: ${type}`);
    }
  }
  lastResultsPersist = Date.now();
  if (loaded > 0 || failed > 0) {
    logger.info('CONN-STORE', `Init complete: ${loaded} loaded, ${failed} failed`);
  }
}

export function getConnection(type: ConnectionType): ConnectionConfig | null {
  return cache[type] || null;
}

export async function setConnection(config: ConnectionConfig): Promise<boolean> {
  if (!masterKey) return false;
  const release = await acquireWriteLock();
  try {
    const type = config.type;
    const plaintext = JSON.stringify(config);
    const blob = encrypt(plaintext, masterKey);
    const store = loadStore();
    store[type] = blob;
    saveStore(store);
    cache[type] = config;
    logOp({ ts: new Date().toISOString(), op: 'set', type, ok: true });
    return true;
  } catch (e: any) {
    logOp({ ts: new Date().toISOString(), op: 'set', type: config.type, ok: false, error: e?.message });
    return false;
  } finally {
    release();
  }
}

export async function deleteConnection(type: ConnectionType): Promise<boolean> {
  if (!cache[type]) return false;
  const release = await acquireWriteLock();
  try {
    const store = loadStore();
    delete store[type];
    saveStore(store);
    // Overwrite cached credentials before removing reference
    cache[type] = {} as ConnectionConfig;
    delete cache[type];
    delete resultsCache[type];
    persistResults();
    logOp({ ts: new Date().toISOString(), op: 'delete', type, ok: true });
    return true;
  } catch (e: any) {
    logOp({ ts: new Date().toISOString(), op: 'delete', type, ok: false, error: e?.message });
    return false;
  } finally {
    release();
  }
}

export function listConnections(): { type: string; configured: boolean; status?: string; error?: string; lastSync?: string; displayName?: string }[] {
  return CONNECTION_TYPES.map(type => {
    const config = cache[type];
    const result = resultsCache[type];
    return {
      type,
      configured: !!config,
      status: config ? (result?.status || 'pending') : 'disabled',
      lastSync: result?.lastSync,
      error: result?.error,
      displayName: config ? (config as { displayName?: string }).displayName : undefined,
    };
  });
}

export function isConfigured(type: ConnectionType): boolean {
  return !!cache[type];
}

export function getConnectionConfig(type: ConnectionType): ConnectionConfig | null {
  return cache[type] || null;
}

export function getConnectionResult(type: ConnectionType): ConnectionResult | null {
  return resultsCache[type] || null;
}

export function setConnectionResult(type: string, result: ConnectionResult) {
  resultsCache[type] = result;
  persistResults();
}

function persistResults() {
  const fp = join(storeDir(), RESULTS_FILE);
  saveWithBackup(fp, JSON.stringify(resultsCache));
  lastResultsPersist = Date.now();
}

export function getStaleResults(): string[] {
  const stale: string[] = [];
  const now = Date.now();
  for (const [type, result] of Object.entries(resultsCache)) {
    if (!result.lastSync) { stale.push(type); continue; }
    const age = now - new Date(result.lastSync).getTime();
    if (age > MAX_RESULTS_AGE_MS && result.status !== 'error') stale.push(type);
  }
  return stale;
}

export function getAllResults(): Record<string, ConnectionResult> {
  return { ...resultsCache };
}

export function getEnabledConnections(): ConnectionType[] {
  return CONNECTION_TYPES.filter(t => {
    const config = cache[t];
    return config && (config as { enabled?: boolean }).enabled !== false;
  }) as ConnectionType[];
}

export function getHealth() {
  const total = CONNECTION_TYPES.length;
  const configured = Object.keys(cache).length;
  const errored = Object.values(resultsCache).filter(r => r.status === 'error').length;
  const synced = Object.values(resultsCache).filter(r => r.status === 'connected').length;
  return { total, configured, synced, errored, results: listConnections() };
}

export function integrityCheck(): { ok: boolean; checked: number; failed: string[]; errors: string[] } {
  const failed: string[] = [];
  const errors: string[] = [];
  if (!masterKey) {
    return { ok: false, checked: 0, failed: [], errors: ['Store not initialized'] };
  }
  const sf = join(storeDir(), CONNECTIONS_FILE);
  if (!existsSync(sf)) {
    return { ok: true, checked: 0, failed: [], errors: [] };
  }
  let store: ConnectionsData;
  try {
    store = JSON.parse(readFileSync(sf, 'utf-8'));
  } catch (e: any) {
    return { ok: false, checked: 0, failed: [], errors: ['Store file unreadable: ' + (e?.message || 'parse error')] };
  }
  for (const [type, blob] of Object.entries(store)) {
    try {
      const plaintext = decrypt(blob, masterKey);
      const parsed = JSON.parse(plaintext);
      const validated = validateConfig(parsed);
      if (!validated) {
        failed.push(type);
        errors.push(`${type}: schema validation failed`);
      }
    } catch (e: any) {
      failed.push(type);
      errors.push(`${type}: ${e?.message || 'decrypt/parse error'}`);
    }
  }
  return { ok: failed.length === 0, checked: Object.keys(store).length, failed, errors };
}
