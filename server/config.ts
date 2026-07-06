import { mkdirSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const BUSINESS_OS_DIR = join(homedir(), '.business-os');

const SUBDIRS = ['config', 'data', 'vectors', 'keys', 'logs', 'backups'];

function ensureDir(dir: string) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function initDataDir() {
  ensureDir(BUSINESS_OS_DIR);
  for (const sub of SUBDIRS) {
    ensureDir(join(BUSINESS_OS_DIR, sub));
  }
  console.log(`📁 Data directory: ${BUSINESS_OS_DIR}`);
}

export function getDataDir(): string {
  return BUSINESS_OS_DIR;
}

export function getSubDir(sub: string): string {
  return join(BUSINESS_OS_DIR, sub);
}

export function readConfigFile(name: string): string | null {
  const fp = join(BUSINESS_OS_DIR, 'config', name);
  if (!existsSync(fp)) return null;
  return readFileSync(fp, 'utf-8');
}

let _onWrite: ((name: string, data: string) => void) | null = null;

export function onConfigWrite(cb: (name: string, data: string) => void): void {
  _onWrite = cb;
}

export function writeConfigFile(name: string, data: string) {
  writeFileSync(join(BUSINESS_OS_DIR, 'config', name), data, 'utf-8');
  try { _onWrite?.(name, data); } catch {}
}

export interface GeneralSettings {
  businessName: string;
  businessType: string;
  activeProduct: string;
  notifyApprovals: boolean;
  notifyErrors: boolean;
  notifySecurity: boolean;
  backupEnabled: boolean;
  backupFrequency: 'daily' | 'weekly' | 'manual';
  backupRetention: number;
  storageBackend: 'memory' | 'sqlite' | 'supabase';
}

const DEFAULT_SETTINGS: GeneralSettings = {
  businessName: 'My Business',
  businessType: 'SaaS',
  activeProduct: 'My Product',
  notifyApprovals: true,
  notifyErrors: true,
  notifySecurity: true,
  backupEnabled: false,
  backupFrequency: 'daily',
  backupRetention: 7,
  storageBackend: 'memory',
};

const SETTINGS_FILE = 'settings.json';

export function readSettings(): GeneralSettings {
  const raw = readConfigFile(SETTINGS_FILE);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(settings: Partial<GeneralSettings>): GeneralSettings {
  const current = readSettings();
  const updated = { ...current, ...settings };
  writeConfigFile(SETTINGS_FILE, JSON.stringify(updated, null, 2));
  return updated;
}

function getDirSize(dir: string): number {
  let total = 0;
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        total += getDirSize(fullPath);
      } else if (entry.isFile()) {
        total += statSync(fullPath).size;
      }
    }
  } catch {}
  return total;
}

export function getDataSizeBytes(): number {
  return getDirSize(BUSINESS_OS_DIR);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export interface ProviderDefaults {
  activeProvider: string;
  defaultModel: string;
  defaultBudget: number;
  autonomyLevel: number;
}

const DEFAULT_PROVIDER_DEFAULTS: ProviderDefaults = {
  activeProvider: 'anthropic',
  defaultModel: 'claude-sonnet-4',
  defaultBudget: 25,
  autonomyLevel: 5,
};

const DEFAULTS_FILE = 'defaults.json';

export function readDefaults(): ProviderDefaults {
  const raw = readConfigFile(DEFAULTS_FILE);
  if (!raw) return { ...DEFAULT_PROVIDER_DEFAULTS };
  try {
    return { ...DEFAULT_PROVIDER_DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PROVIDER_DEFAULTS };
  }
}

export function writeDefaults(updates: Partial<ProviderDefaults>): ProviderDefaults {
  const updated = { ...readDefaults(), ...updates };
  writeConfigFile(DEFAULTS_FILE, JSON.stringify(updated, null, 2));
  return updated;
}
