import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import { existsSync, readFileSync, writeFileSync, unlinkSync, renameSync, mkdirSync, readdirSync, statSync, copyFileSync } from 'fs';
import { readdir, readFile, stat } from 'fs/promises';
import { join, basename, resolve, relative } from 'path';
import { getDataDir, getSubDir, readSettings, writeSettings, formatBytes } from './config';
import { listConfiguredProviders, hasAnyKeys } from './keystore';
import { logger } from './observability/logger';
import { getAgents, addLog } from './store';

const ALGORITHM = 'aes-256-gcm';
const BACKUP_EXT = '.bos-backup';
const BACKUP_KEY_FILE = 'backup.key';

interface BackupManifest {
  version: string;
  createdAt: string;
  checksum: string;
  algorithm: string;
  files: string[];
  metadata: {
    businessName: string;
    agentCount: number;
    configuredProviders: string[];
    dataSizeBytes: number;
  };
}

interface BackupEntry {
  path: string;
  content: string;
}

function getBackupKey(): Buffer {
  const bkf = join(getSubDir('keys'), BACKUP_KEY_FILE);
  if (existsSync(bkf)) {
    const hex = readFileSync(bkf, 'utf-8').trim();
    return Buffer.from(hex, 'hex');
  }
  const key = randomBytes(32);
  writeFileSync(bkf, key.toString('hex'), { mode: 0o600 });
  return key;
}

async function collectBackupData(): Promise<BackupEntry[]> {
  const dataDir = getDataDir();

  async function readDir(dir: string, prefix: string): Promise<BackupEntry[]> {
    try {
      const files = await readdir(dir);
      const results = await Promise.all(files.map(async file => {
        const fp = join(dir, file);
        const s = await stat(fp);
        if (!s.isFile()) return null;
        const content = await readFile(fp, 'utf-8');
        return { path: `${prefix}/${file}`, content };
      }));
      return results.filter((e): e is BackupEntry => e !== null);
    } catch {
      return [];
    }
  }

  const [configEntries, keysEntries, vectorEntries, logEntries, memoryEntries, archiveEntries] = await Promise.all([
    readDir(getSubDir('config'), 'config'),
    (async () => {
      const keysDir = getSubDir('keys');
      try {
        const results = await Promise.all(
          ['master.key', 'keystore.json', BACKUP_KEY_FILE].map(async file => {
            const fp = join(keysDir, file);
            const content = await readFile(fp, 'utf-8').catch(() => null);
            return content ? { path: `keys/${file}`, content } : null;
          })
        );
        return results.filter((e): e is BackupEntry => e !== null);
      } catch {
        return [];
      }
    })(),
    readDir(getSubDir('vectors'), 'vectors'),
    readDir(getSubDir('logs'), 'logs'),
    (async () => {
      const memoryDir = getSubDir('memory');
      return readDir(memoryDir, 'memory');
    })(),
    (async () => {
      const archiveDir = join(getSubDir('memory'), 'episodic-archive');
      try {
        const files = await readdir(archiveDir);
        const results = await Promise.all(files.map(async file => {
          const fp = join(archiveDir, file);
          const s = await stat(fp);
          if (!s.isFile() || s.size >= 50 * 1024 * 1024) return null;
          const content = await readFile(fp, 'utf-8').catch(() => null);
          return content ? { path: `memory/episodic-archive/${file}`, content } : null;
        }));
        return results.filter((e): e is BackupEntry => e !== null);
      } catch {
        return [];
      }
    })(),
  ]);

  const runtimeData = JSON.stringify({
    agents: await getAgents(),
    providerKeys: listConfiguredProviders(),
    hasAnyKeys: hasAnyKeys(),
  });

  return [
    ...configEntries, ...keysEntries, ...vectorEntries,
    ...logEntries, ...memoryEntries, ...archiveEntries,
    { path: 'runtime.json', content: runtimeData },
  ];
}

function computeHash(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export async function createBackup(): Promise<{ path: string; hash: string; size: number }> {
  const entries = await collectBackupData();

  const manifest: BackupManifest = {
    version: '1.0.0',
    createdAt: new Date().toISOString(),
    checksum: '',
    algorithm: 'aes-256-gcm + gzip',
    files: entries.map(e => e.path),
    metadata: {
      businessName: readSettings().businessName,
      agentCount: 0,
      configuredProviders: listConfiguredProviders(),
      dataSizeBytes: Buffer.byteLength(JSON.stringify(entries)),
    },
  };

  const package_ = JSON.stringify({ manifest, entries }, null, 2);
  const compressed = gzipSync(Buffer.from(package_, 'utf-8'));
  const hash = computeHash(compressed);
  manifest.checksum = hash;

  const backupKey = getBackupKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM, backupKey, iv);
  let encrypted = cipher.update(compressed);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  const tag = cipher.getAuthTag();

  const encryptedHash = computeHash(encrypted);
  const header = JSON.stringify({ iv: iv.toString('hex'), tag: tag.toString('hex'), hash: encryptedHash });
  const headerBuf = Buffer.from(header.padEnd(256, ' ') + '\n', 'utf-8');
  const finalBuf = Buffer.concat([headerBuf, encrypted]);

  const backupDir = getSubDir('backups');
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const h12 = d.getHours() % 12 || 12;
  const ampm = d.getHours() < 12 ? 'AM' : 'PM';
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const tz = `${sign}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`;
  const timestamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(h12)}-${pad(d.getMinutes())}-${pad(d.getSeconds())}${ampm}${tz}`;
  const filename = `backup-${timestamp}-${hash.slice(0, 12)}${BACKUP_EXT}`;
  const backupPath = join(backupDir, filename);

  let tmpFile = '';
  try {
    tmpFile = backupPath + '.tmp.' + Date.now();
    writeFileSync(tmpFile, finalBuf);
    renameSync(tmpFile, backupPath);
  } catch (e) {
    try { unlinkSync(tmpFile); } catch { logger.warn('[BACKUP] Failed to cleanup tmp file', (e as Error)?.message); }
    throw e;
  }

  return { path: backupPath, hash, size: finalBuf.length };
}

function readBackupHeader(fp: string): { iv: Buffer; tag: Buffer; hash: string; dataStart: number } {
  const raw = readFileSync(fp);
  const headerLineEnd = raw.indexOf('\n');
  if (headerLineEnd === -1) throw new Error('Invalid backup file: no header');
  const header = JSON.parse(raw.slice(0, headerLineEnd).toString().trim());
  return {
    iv: Buffer.from(header.iv, 'hex'),
    tag: Buffer.from(header.tag, 'hex'),
    hash: header.hash,
    dataStart: headerLineEnd + 1,
  };
}

function verifyBackupHash(fp: string, header: { hash: string; dataStart: number }): boolean {
  const raw = readFileSync(fp);
  const encryptedData = raw.slice(header.dataStart);
  const computed = computeHash(encryptedData);
  return computed === header.hash;
}

function decryptBackup(fp: string): BackupEntry[] {
  const header = readBackupHeader(fp);

  if (!verifyBackupHash(fp, header)) {
    throw new Error('Backup integrity check FAILED: hash mismatch. File may be corrupted.');
  }

  const backupKey = getBackupKey();
  const raw = readFileSync(fp);
  const encryptedData = raw.slice(header.dataStart);

  const decipher = createDecipheriv(ALGORITHM, backupKey, header.iv);
  decipher.setAuthTag(header.tag);
  let decrypted = decipher.update(encryptedData);
  decrypted = Buffer.concat([decrypted, decipher.final()]);

  const decompressed = gunzipSync(decrypted);
  const parsed = JSON.parse(decompressed.toString('utf-8'));

  return parsed.entries as BackupEntry[];
}

/**
 * Resolve a backup name to an absolute path, strictly contained within the backups dir.
 * Returns null if the name is unsafe (path traversal, separators, `..`, escapes the dir).
 */
export function resolveBackupPath(name: string): string | null {
  if (!name || typeof name !== 'string') return null;
  if (name.includes('/') || name.includes('\\') || name.includes('..') || name !== basename(name)) return null;
  const dir = resolve(getSubDir('backups'));
  const fp = resolve(dir, name);
  if (relative(dir, fp) !== name) return null;
  return fp;
}

export function verifyBackup(name: string): { ok: boolean; error?: string; details?: Record<string, unknown> } {
  const fp = resolveBackupPath(name);
  if (!fp) {
    return { ok: false, error: 'Invalid backup name (path traversal blocked)' };
  }
  if (!existsSync(fp)) {
    return { ok: false, error: 'Backup file not found' };
  }

  try {
    const header = readBackupHeader(fp);
    const hashOk = verifyBackupHash(fp, header);

    if (!hashOk) {
      return { ok: false, error: 'SHA-256 hash mismatch — file corrupted' };
    }

    let decryptOk = true;
    try {
      decryptBackup(fp);
    } catch {
      decryptOk = false;
    }

    const stat = statSync(fp);
    const allOk = hashOk && decryptOk;

    return {
      ok: allOk,
      ...(allOk ? {} : { error: 'Decryption failed — key may have changed or file is damaged' }),
      details: {
        size: formatBytes(stat.size),
        hash: header.hash.slice(0, 16) + '...',
        hashVerified: hashOk,
        decryptable: decryptOk,
        lastModified: stat.mtime.toISOString(),
      },
    };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

export function listBackups(): { name: string; size: string; date: string; hash: string }[] {
  const backupDir = getSubDir('backups');
  if (!existsSync(backupDir)) return [];

  const files = readdirSync(backupDir)
    .filter(f => f.endsWith(BACKUP_EXT))
    .sort()
    .reverse();

  return files.map(name => {
    const fp = join(backupDir, name);
    const stat = statSync(fp);
    let hash = '';
    try {
      const header = readBackupHeader(fp);
      hash = header.hash.slice(0, 12);
    } catch { logger.warn('[BACKUP] Failed to read header for', name); }
    return { name, size: formatBytes(stat.size), date: stat.mtime.toISOString(), hash };
  });
}

export async function restoreBackup(name: string): Promise<{ ok: boolean; error?: string; path?: string }> {
  const backupDir = getSubDir('backups');
  const fp = join(backupDir, name);

  if (!existsSync(fp)) {
    return { ok: false, error: 'Backup file not found' };
  }

  const preRestoreSnapshot = await createBackup();

  try {
    const entries = decryptBackup(fp);

    const configDir = getSubDir('config');
    for (const entry of entries) {
      if (entry.path === 'runtime.json') continue;
      const parts = entry.path.split('/');
      const dir = join(getDataDir(), ...parts.slice(0, -1));
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const targetPath = join(getDataDir(), entry.path);
      writeFileSync(targetPath, entry.content, 'utf-8');
    }

    const runtimeEntry = entries.find(e => e.path === 'runtime.json');
    if (runtimeEntry) {
      try {
        const data = JSON.parse(runtimeEntry.content);
        const settingsDir = getSubDir('config');
        if (!existsSync(settingsDir)) mkdirSync(settingsDir, { recursive: true });
        writeFileSync(join(settingsDir, 'restored-runtime.json'), JSON.stringify(data, null, 2), 'utf-8');
      } catch { logger.warn('BACKUP', 'Failed to write restored runtime.json'); }
    }

    addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `Backup restored: ${name} (pre-restore snapshot: ${basename(preRestoreSnapshot.path)})`,
      type: 'info',
      color: 'teal',
    });

    return { ok: true, path: preRestoreSnapshot.path };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

export function cleanupOldBackups(retention: number): number {
  const all = listBackups();
  if (all.length <= retention) return 0;

  const toDelete = all.slice(retention);
  for (const b of toDelete) {
    try {
      unlinkSync(join(getSubDir('backups'), b.name));
    } catch { logger.warn('[BACKUP] Failed to delete old backup', b.name); }
  }
  return toDelete.length;
}

export function getBackupHealth(): {
  healthy: boolean;
  totalBackups: number;
  lastBackup: string | null;
  totalSize: string;
  encrypted: boolean;
  offsiteConfigured: boolean;
} {
  const backups = listBackups();
  const lastBackup = backups.length > 0 ? backups[0].date : null;
  const totalSizeBytes = backups.reduce((sum, b) => {
    try {
      return sum + statSync(join(getSubDir('backups'), b.name)).size;
    } catch {
      return sum;
    }
  }, 0);

  const offsiteConfig = readBackupStorageConfig();

  return {
    healthy: backups.length > 0,
    totalBackups: backups.length,
    lastBackup,
    totalSize: formatBytes(totalSizeBytes),
    encrypted: true,
    offsiteConfigured: offsiteConfig.provider !== 'none',
  };
}

interface BackupStorageConfig {
  provider: 'none' | 'r2' | 'b2';
  bucket: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const DEFAULT_STORAGE_CONFIG: BackupStorageConfig = {
  provider: 'none',
  bucket: '',
  endpoint: '',
  accessKeyId: '',
  secretAccessKey: '',
};

const STORAGE_CONFIG_FILE = 'backup-storage.json';

interface EncryptedCredentials {
  iv: string;
  tag: string;
  data: string;
}

interface RawStorageFile {
  provider: string;
  bucket?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  encryptedCredentials?: EncryptedCredentials;
}

function encryptCredentials(plain: string, key: Buffer): EncryptedCredentials {
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(plain, 'utf-8', 'hex');
  encrypted += cipher.final('hex');
  return { iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'), data: encrypted };
}

function decryptCredentials(blob: EncryptedCredentials, key: Buffer): string {
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(blob.tag, 'hex'));
  let decrypted = decipher.update(blob.data, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');
  return decrypted;
}

export function readBackupStorageConfig(): BackupStorageConfig {
  try {
    const raw = readFileSync(join(getSubDir('config'), STORAGE_CONFIG_FILE), 'utf-8');
    const parsed: RawStorageFile = JSON.parse(raw);

    // Old-format: plaintext credentials — migrate on next write, return as-is
    if (parsed.accessKeyId !== undefined) {
      return {
        provider: parsed.provider as BackupStorageConfig['provider'],
        bucket: parsed.bucket ?? '',
        endpoint: parsed.endpoint ?? '',
        accessKeyId: parsed.accessKeyId ?? '',
        secretAccessKey: parsed.secretAccessKey ?? '',
      };
    }

    // New-format: encrypted credentials
    if (parsed.encryptedCredentials) {
      const key = getBackupKey();
      const credsJson = decryptCredentials(parsed.encryptedCredentials, key);
      const creds = JSON.parse(credsJson);
      return {
        provider: parsed.provider as BackupStorageConfig['provider'],
        bucket: parsed.bucket ?? '',
        endpoint: parsed.endpoint ?? '',
        accessKeyId: creds.accessKeyId ?? '',
        secretAccessKey: creds.secretAccessKey ?? '',
      };
    }

    return { ...DEFAULT_STORAGE_CONFIG };
  } catch {
    return { ...DEFAULT_STORAGE_CONFIG };
  }
}

export function writeBackupStorageConfig(config: Partial<BackupStorageConfig>): BackupStorageConfig {
  const current = readBackupStorageConfig();
  const updated = { ...current, ...config };

  // Encrypt the sensitive credentials and store only non-sensitive fields in the clear
  const key = getBackupKey();
  const credsJson = JSON.stringify({
    accessKeyId: updated.accessKeyId,
    secretAccessKey: updated.secretAccessKey,
  });
  const encrypted = encryptCredentials(credsJson, key);

  const toWrite: RawStorageFile = {
    provider: updated.provider,
    bucket: updated.bucket,
    endpoint: updated.endpoint,
    encryptedCredentials: encrypted,
  };
  writeFileSync(join(getSubDir('config'), STORAGE_CONFIG_FILE), JSON.stringify(toWrite, null, 2), 'utf-8');
  return updated;
}

interface BackupSchedule {
  enabled: boolean;
  intervalHours: number;
  retentionCount: number;
  lastRun: string | null;
  nextRun: string | null;
}

const DEFAULT_SCHEDULE: BackupSchedule = {
  enabled: false,
  intervalHours: 24,
  retentionCount: 30,
  lastRun: null,
  nextRun: null,
};

const SCHEDULE_FILE = 'backup-schedule.json';

export function readBackupSchedule(): BackupSchedule {
  try {
    const raw = readFileSync(join(getSubDir('config'), SCHEDULE_FILE), 'utf-8');
    return { ...DEFAULT_SCHEDULE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

export function writeBackupSchedule(schedule: Partial<BackupSchedule>): BackupSchedule {
  const current = readBackupSchedule();
  const updated = { ...current, ...schedule };

  if (updated.enabled && updated.intervalHours > 0) {
    const ms = updated.intervalHours * 60 * 60 * 1000;
    updated.nextRun = new Date(Date.now() + ms).toISOString();
  } else {
    updated.nextRun = null;
  }

  writeFileSync(join(getSubDir('config'), SCHEDULE_FILE), JSON.stringify(updated, null, 2), 'utf-8');
  return updated;
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

export function getBackupPath(name: string): string | null {
  const fp = resolveBackupPath(name);
  return fp && existsSync(fp) ? fp : null;
}

export function getBackupTimestamp(name: string): string | null {
  const fp = getBackupPath(name);
  if (!fp) return null;
  try {
    return statSync(fp).mtime.toISOString();
  } catch {
    return null;
  }
}

export function startBackupScheduler() {
  stopBackupScheduler();
  const schedule = readBackupSchedule();
  if (!schedule.enabled || schedule.intervalHours <= 0) return;

  const ms = schedule.intervalHours * 60 * 60 * 1000;
  schedulerTimer = setInterval(async () => {
    try {
      const result = await createBackup();
      cleanupOldBackups(schedule.retentionCount);
      try { (await import('./journal')).truncateJournal(); } catch { logger.error('BACKUP', 'Failed to truncate journal after backup'); }
      const sched = readBackupSchedule();
      sched.lastRun = new Date().toISOString();
      sched.nextRun = new Date(Date.now() + ms).toISOString();
      writeBackupSchedule(sched);
      addLog({
        timestamp: new Date().toLocaleTimeString(),
        department: 'System',
        message: `Auto-backup completed: ${basename(result.path)} (${formatBytes(result.size)})`,
        type: 'info',
        color: 'teal',
      });
    } catch (e: any) {
      addLog({
        timestamp: new Date().toLocaleTimeString(),
        department: 'System',
        message: `Auto-backup failed: ${e.message}`,
        type: 'error',
        color: 'rose',
      });
    }
  }, ms);

  const nextRun = new Date(Date.now() + ms);
  const sched = readBackupSchedule();
  sched.nextRun = nextRun.toISOString();
  sched.lastRun = sched.lastRun || null;
  writeBackupSchedule(sched);
}

export function stopBackupScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
