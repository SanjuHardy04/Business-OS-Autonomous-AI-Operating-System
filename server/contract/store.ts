import { logger } from '../observability/logger';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  AppRegistration, AppRegistrationSchema,
  UniversalEvent, Command, DlqEntry,
  AppContractConfig, AppContractConfigSchema,
} from './types';

class RegistryStore extends BaseFileStore<AppRegistration[]> {
  constructor() {
    super({ domain: 'CONTRACT', subDir: 'contract', fileName: 'registry.json' });
  }
  protected createDefault(): AppRegistration[] { return []; }
  getAll(): AppRegistration[] { return this.getRaw() ?? []; }
}

class EventsStore extends BaseFileStore<UniversalEvent[]> {
  constructor() {
    super({ domain: 'CONTRACT', subDir: 'contract', fileName: 'events.jsonl' });
  }
  protected createDefault(): UniversalEvent[] { return []; }
  getAll(): UniversalEvent[] { return this.getRaw() ?? []; }
}

class DlqStore extends BaseFileStore<DlqEntry[]> {
  constructor() {
    super({ domain: 'CONTRACT', subDir: 'contract', fileName: 'dlq.json' });
  }
  protected createDefault(): DlqEntry[] { return []; }
  getAll(): DlqEntry[] { return this.getRaw() ?? []; }
}

class CommandsStore extends BaseFileStore<Command[]> {
  constructor() {
    super({ domain: 'CONTRACT', subDir: 'contract', fileName: 'commands.json' });
  }
  protected createDefault(): Command[] { return []; }
  getAll(): Command[] { return this.getRaw() ?? []; }
}

class ConfigStore extends BaseFileStore<AppContractConfig> {
  constructor() {
    super({ domain: 'CONTRACT', subDir: 'contract', fileName: 'config.json' });
  }
  protected createDefault(): AppContractConfig {
    return AppContractConfigSchema.parse({});
  }
  get(): AppContractConfig { return this.getRaw() ?? AppContractConfigSchema.parse({}); }
}

const registryStore = new RegistryStore();
const eventsStore = new EventsStore();
const dlqStore = new DlqStore();
const commandsStore = new CommandsStore();
const configStore = new ConfigStore();

function getAllRaw(): AppRegistration[] {
  return registryStore.getAll();
}

function getAllEventsRaw(): UniversalEvent[] {
  return eventsStore.getAll();
}

function getAllDlqRaw(): DlqEntry[] {
  return dlqStore.getAll();
}

function getAllCommandsRaw(): Command[] {
  return commandsStore.getAll();
}

export function getApp(id: string): AppRegistration | undefined {
  const found = getAllRaw().find(a => a.id === id);
  return found ? { ...found } : undefined;
}

export function getAppByApiKey(apiKey: string): AppRegistration | undefined {
  const found = getAllRaw().find(a => a.apiKey === apiKey);
  return found ? { ...found } : undefined;
}

export function getAllApps(): AppRegistration[] {
  return [...getAllRaw()];
}

export function registerApp(data: AppRegistration): AppRegistration {
  const all = getAllRaw();
  all.push(data);
  registryStore.doAtomicWrite(all);
  return data;
}

export async function updateApp(id: string, updates: Partial<AppRegistration>): Promise<AppRegistration | null> {
  const all = getAllRaw();
  const idx = all.findIndex(a => a.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates, id, updatedAt: new Date().toISOString() };
  if (await registryStore.doWriteWithMutex(all)) {
    return all[idx];
  }
  return null;
}

export async function deleteApp(id: string): Promise<boolean> {
  const all = getAllRaw();
  const idx = all.findIndex(a => a.id === id);
  if (idx === -1) return false;
  all.splice(idx, 1);
  return registryStore.doWriteWithMutex(all);
}

export async function updateAppStatus(id: string, status: AppRegistration['status']): Promise<boolean> {
  const result = await updateApp(id, { status } as any);
  return result !== null;
}

export async function recordEvent(event: UniversalEvent): Promise<boolean> {
  const events = getAllEventsRaw();
  events.push(event);

  const maxEvents = 10000;
  while (events.length > maxEvents) events.shift();

  return eventsStore.doWriteWithMutex(events);
}

export function getEvents(limit = 100): UniversalEvent[] {
  return [...getAllEventsRaw()].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit);
}

export function getEventsByApp(appId: string, limit = 100): UniversalEvent[] {
  return getAllEventsRaw()
    .filter(e => e.appId === appId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function addToDlq(entry: DlqEntry): Promise<boolean> {
  const entries = getAllDlqRaw();
  entries.push(entry);

  const config = configStore.get();
  const maxDlq = config.dlqMaxSize ?? 10000;
  while (entries.length > maxDlq) entries.shift();

  return dlqStore.doWriteWithMutex(entries);
}

export function getDlqEntries(resolved = false): DlqEntry[] {
  return getAllDlqRaw().filter(e => e.resolved === resolved);
}

export async function resolveDlqEntry(id: string): Promise<boolean> {
  const entries = getAllDlqRaw();
  const idx = entries.findIndex(e => e.id === id);
  if (idx === -1) return false;
  entries[idx].resolved = true;
  entries[idx].resolvedAt = new Date().toISOString();
  return dlqStore.doWriteWithMutex(entries);
}

export async function retryDlqEntry(id: string): Promise<DlqEntry | null> {
  const entries = getAllDlqRaw();
  const idx = entries.findIndex(e => e.id === id);
  if (idx === -1) return null;
  const entry = { ...entries[idx], resolved: false, resolvedAt: null };
  entries.splice(idx, 1);
  if (await dlqStore.doWriteWithMutex(entries)) {
    return entry;
  }
  return null;
}

export async function recordCommand(command: Command): Promise<boolean> {
  const commands = getAllCommandsRaw();
  commands.push(command);
  return commandsStore.doWriteWithMutex(commands);
}

export async function updateCommand(id: string, updates: Partial<Command>): Promise<Command | null> {
  const all = getAllCommandsRaw();
  const idx = all.findIndex(c => c.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates, id };
  if (await commandsStore.doWriteWithMutex(all)) {
    return all[idx];
  }
  return null;
}

export function getCommands(appId?: string, limit = 50): Command[] {
  let commands = [...getAllCommandsRaw()].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  if (appId) commands = commands.filter(c => c.appId === appId);
  return commands.slice(0, limit);
}

export function getConfig(): AppContractConfig {
  return configStore.get();
}

export function updateConfig(updates: Partial<AppContractConfig>): AppContractConfig {
  const current = configStore.get();
  const updated = { ...current, ...updates };
  configStore.doAtomicWrite(updated);
  configStore.invalidateCache();
  return updated;
}

export function getHealth() {
  const profiles = getAllRaw();
  const events = getAllEventsRaw();
  const dlq = getAllDlqRaw();
  const now = new Date();
  const zombieDays = configStore.get().zombieInactiveDays ?? 14;
  const zombieCutoff = new Date(now.getTime() - zombieDays * 24 * 60 * 60 * 1000).toISOString();
  return {
    status: 'ok' as const,
    uptime: process.uptime().toFixed(0) + 's',
    appsRegistered: profiles.length,
    eventsReceived: events.length,
    commandsSent: getAllCommandsRaw().length,
    dlqCount: dlq.length,
    zombieApps: profiles.filter(a => a.lastEventAt && a.lastEventAt < zombieCutoff).length,
  };
}

export async function resetContractData(): Promise<boolean> {
  registryStore.reset();
  eventsStore.reset();
  dlqStore.reset();
  commandsStore.reset();
  configStore.reset();
  return true;
}

export function invalidateCaches(): void {
  registryStore.invalidateCache();
  eventsStore.invalidateCache();
  dlqStore.invalidateCache();
  commandsStore.invalidateCache();
  configStore.invalidateCache();
}
