import { mkdirSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, basename } from 'path';
import { homedir } from 'os';

export let BUSINESS_OS_DIR = join(homedir(), '.business-os');

/** Test-only override — call with `undefined` to reset to default. */
export function setDataDirOverride(dir?: string) {
  BUSINESS_OS_DIR = dir ?? join(homedir(), '.business-os');
}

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
  console.log(`Data directory: ${BUSINESS_OS_DIR}`);
}

export function getDataDir(): string {
  return BUSINESS_OS_DIR;
}

export function getSubDir(sub: string): string {
  return join(BUSINESS_OS_DIR, sub);
}

/** Defense-in-depth: config file names must be plain basenames — block path traversal (`../`, separators). */
function assertSafeConfigName(name: string): void {
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || name !== basename(name)) {
    throw new Error(`Invalid config file name (path traversal blocked): ${name}`);
  }
}

export function readConfigFile(name: string): string | null {
  try {
    assertSafeConfigName(name);
  } catch {
    return null;
  }
  const fp = join(BUSINESS_OS_DIR, 'config', name);
  if (!existsSync(fp)) return null;
  return readFileSync(fp, 'utf-8');
}

let _onWrite: ((name: string, data: string) => void) | null = null;

export function onConfigWrite(cb: (name: string, data: string) => void): void {
  _onWrite = cb;
}

export function writeConfigFile(name: string, data: string) {
  assertSafeConfigName(name);
  writeFileSync(join(BUSINESS_OS_DIR, 'config', name), data, 'utf-8');
  try { _onWrite?.(name, data); } catch { console.warn('[CONFIG] onWrite callback failed for', name); }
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
  } catch { console.warn('[CONFIG] Failed to stat files in dir'); }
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
  defaultModel: 'claude-sonnet-5',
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

export interface CustomProviderEntry {
  name: string;
  baseUrl: string;
  pricing?: { input: number; output: number };
}

const CUSTOM_PROVIDERS_FILE = 'custom-providers.json';

export function readCustomProviders(): CustomProviderEntry[] {
  const raw = readConfigFile(CUSTOM_PROVIDERS_FILE);
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

export function addCustomProvider(entry: CustomProviderEntry): void {
  const providers = readCustomProviders();
  const idx = providers.findIndex(p => p.name === entry.name);
  if (idx >= 0) providers[idx] = entry;
  else providers.push(entry);
  writeConfigFile(CUSTOM_PROVIDERS_FILE, JSON.stringify(providers, null, 2));
}

export function removeCustomProvider(name: string): boolean {
  const providers = readCustomProviders();
  const idx = providers.findIndex(p => p.name === name);
  if (idx < 0) return false;
  providers.splice(idx, 1);
  writeConfigFile(CUSTOM_PROVIDERS_FILE, JSON.stringify(providers, null, 2));
  return true;
}
