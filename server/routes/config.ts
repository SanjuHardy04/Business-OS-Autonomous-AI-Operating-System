import { Hono } from 'hono';
import { setProviderKey, deleteProviderKey, hasProviderKey, listConfiguredProviders, hasAnyKeys } from '../keystore';
import { setDefaults, getDefaults, refreshProviders, getActiveProviderName } from '../ai/router';
import { updateContext } from '../ai/context';
import { readSettings, writeSettings, getDataSizeBytes, formatBytes, getDataDir, getSubDir, writeDefaults } from '../config';
import { getAgents, updateAgent, addLog, isDemoMode, wakeAgentsIfConfigured } from '../store';
import { createBackup, listBackups, verifyBackup, restoreBackup, cleanupOldBackups, getBackupHealth, getBackupPath, getBackupTimestamp, readBackupSchedule, writeBackupSchedule, readBackupStorageConfig, writeBackupStorageConfig, startBackupScheduler, stopBackupScheduler } from '../backup';
import { getEntriesSince, replayJournalEntries, getJournalStats, truncateJournal } from '../journal';
import { readFileSync, existsSync, writeFileSync, renameSync, unlinkSync } from 'fs';
import { join } from 'path';

const app = new Hono();

// ─── AI Provider Keys ───────────────────────────────────────────

app.post('/keys', async (c) => {
  const { provider, key } = await c.req.json();
  if (!provider || !key) {
    return c.json({ error: 'provider and key are required' }, 400);
  }
  const validProviders = ['anthropic', 'openai', 'gemini'];
  if (!validProviders.includes(provider)) {
    return c.json({ error: `Invalid provider. Must be one of: ${validProviders.join(', ')}` }, 400);
  }
  setProviderKey(provider, key);
  refreshProviders();
  const woken = await wakeAgentsIfConfigured();
  if (woken > 0) {
    await addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `${woken} agent(s) activated after API key configured`,
      type: 'info',
      color: 'teal',
    });
  }
  return c.json({ ok: true, provider, configured: true, demoMode: isDemoMode(), agentsActivated: woken });
});

app.get('/keys', async (c) => {
  const providers = listConfiguredProviders();
  const status: Record<string, boolean> = {};
  for (const p of ['anthropic', 'openai', 'gemini', 'deepseek', 'zhipu']) {
    status[p] = hasProviderKey(p);
  }
  return c.json({ providers, status, hasAnyKeys: hasAnyKeys() });
});

app.delete('/keys/:provider', async (c) => {
  const { provider } = c.req.param();
  const deleted = deleteProviderKey(provider);
  if (deleted) refreshProviders();
  return c.json({ ok: deleted, provider });
});

// ─── Defaults ───────────────────────────────────────────────────

app.post('/defaults', async (c) => {
  const body = await c.req.json();
  const updates: Record<string, unknown> = {};
  if (body.activeProvider) updates.activeProvider = body.activeProvider;
  if (body.defaultModel) updates.defaultModel = body.defaultModel;
  if (body.defaultBudget != null) updates.defaultBudget = body.defaultBudget;
  if (body.autonomyLevel != null) updates.autonomyLevel = body.autonomyLevel;

  const saved = writeDefaults(updates as Parameters<typeof writeDefaults>[0]);
  setDefaults(saved);
  updateContext({
    settings: {
      defaultModel: saved.defaultModel,
      autonomyLevel: saved.autonomyLevel,
    },
  });

  refreshProviders();

  return c.json({ ok: true, defaults: getDefaults() });
});

app.get('/defaults', async (c) => {
  return c.json(getDefaults());
});

// ─── General Settings (notifications, business info, backup) ────

app.get('/settings', async (c) => {
  return c.json(readSettings());
});

app.post('/settings', async (c) => {
  const body = await c.req.json();
  const updated = writeSettings(body);
  updateContext({
    businessName: updated.businessName,
    businessType: updated.businessType,
    activeProduct: updated.activeProduct,
  });
  return c.json({ ok: true, settings: updated });
});

// ─── System Status ──────────────────────────────────────────────

app.get('/status', async (c) => {
  const defaults = getDefaults();
  const providers = listConfiguredProviders();
  const activeProviderConfigured = hasProviderKey(defaults.activeProvider);
  const sizeBytes = getDataSizeBytes();
  const allAgents = await getAgents();
  const activeCount = allAgents.filter(a => a.status === 'active').length;
  const offlineCount = allAgents.filter(a => a.status === 'offline').length;
  const settings = readSettings();

  return c.json({
    activeProvider: defaults.activeProvider,
    activeProviderConfigured,
    anyKeysConfigured: hasAnyKeys(),
    demoMode: isDemoMode(),
    configuredProviders: providers,
    defaults,
    dataDir: getDataDir(),
    dataSize: formatBytes(sizeBytes),
    dataSizeBytes: sizeBytes,
    totalAgents: allAgents.length,
    activeAgents: activeCount,
    offlineAgents: offlineCount,
    settings,
  });
});

// ─── Health Check ───────────────────────────────────────────────

app.get('/health', async (c) => {
  const dataDir = getDataDir();
  const dataDirExists = existsSync(dataDir);
  const sizeBytes = getDataSizeBytes();
  const providers = listConfiguredProviders();
  const settings = readSettings();
  const allAgents = await getAgents();

  const checks = {
    dataDirectory: { ok: dataDirExists, detail: dataDirExists ? `${formatBytes(sizeBytes)} at ${dataDir}` : 'Missing' },
    keystore: { ok: hasAnyKeys(), detail: hasAnyKeys() ? `${providers.length} provider(s) configured` : 'No keys set — demo mode' },
    aiProviders: { ok: hasAnyKeys(), detail: providers.length > 0 ? providers.join(', ') : 'None — add keys in Settings' },
    storageBackend: { ok: true, detail: settings.storageBackend },
    agents: { ok: allAgents.length > 0, detail: `${allAgents.length} total, ${allAgents.filter(a => a.status === 'active').length} active` },
  };

  const requiredOk = checks.dataDirectory.ok && checks.agents.ok;
  const totalHealth = !requiredOk ? 'degraded' : isDemoMode() ? 'setup' : Object.values(checks).every(c => c.ok) ? 'healthy' : 'degraded';

  return c.json({ status: totalHealth, checks });
});

// ─── Export ─────────────────────────────────────────────────────

app.post('/export', async (c) => {
  const settings = readSettings();
  const defaults = getDefaults();
  const providers = listConfiguredProviders();
  const agents = await getAgents();

  const exportData = {
    exportedAt: new Date().toISOString(),
    osVersion: '1.0.0',
    data: {
      settings,
      defaults,
      configuredProviders: providers,
      agents: agents.map(a => ({
        id: a.id, name: a.name, role: a.role, model: a.model,
        status: a.status, tier: a.tier, departmentId: a.departmentId,
        autonomyLevel: a.autonomyLevel, dailyBudget: a.dailyBudget,
      })),
    },
  };

  return c.json(exportData);
});

// ─── Restart All Agents ─────────────────────────────────────────

app.post('/restart-agents', async (c) => {
  if (!hasAnyKeys()) {
    return c.json({ ok: false, error: 'Add API keys in Settings before restarting agents' }, 400);
  }
  const agents = await getAgents();
  let restarted = 0;
  for (const agent of agents) {
    if (agent.status === 'killed') continue;
    await updateAgent(agent.id, {
      status: 'active',
      progress: 0,
      currentTask: '',
      lastAction: 'Restarted',
      lastActionTime: new Date().toLocaleTimeString(),
    });
    restarted++;
  }
  await addLog({
    timestamp: new Date().toLocaleTimeString(),
    department: 'System',
    message: `All ${restarted} agents restarted via Settings`,
    type: 'info',
    color: 'teal',
  });
  return c.json({ ok: true, restarted });
});

// ─── Backup ─────────────────────────────────────────────────────

app.post('/backup/run', async (c) => {
  try {
    const result = await createBackup();
    await addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `Backup created: ${result.path}`,
      type: 'info',
      color: 'teal',
    });
    return c.json({ ok: true, path: result.path, size: result.size, hash: result.hash });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

app.get('/backup/list', async (c) => {
  const backups = listBackups();
  return c.json({ backups });
});

app.post('/backup/verify/:name', async (c) => {
  const { name } = c.req.param();
  const result = verifyBackup(name);
  return c.json(result);
});

app.post('/backup/restore/:name', async (c) => {
  const { name } = c.req.param();

  if (restoreLock) {
    return c.json({ ok: false, error: 'A restore is already in progress. Wait for it to complete.' }, 429);
  }

  restoreLock = true;
  try {
    const result = await restoreBackup(name);
    if (!result.ok) {
      return c.json(result, 400);
    }
    return c.json(result);
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  } finally {
    restoreLock = false;
    restoreLastRun = Date.now();
  }
});

app.post('/backup/cleanup', async (c) => {
  const schedule = readBackupSchedule();
  const deleted = cleanupOldBackups(schedule.retentionCount);
  return c.json({ ok: true, deleted });
});

app.get('/backup/health', async (c) => {
  const health = getBackupHealth();
  const schedule = readBackupSchedule();
  return c.json({ ...health, schedule });
});

// ─── Backup Schedule ──────────────────────────────────────────

app.get('/backup/schedule', async (c) => {
  return c.json(readBackupSchedule());
});

app.post('/backup/schedule', async (c) => {
  const body = await c.req.json();
  const updated = writeBackupSchedule({
    enabled: body.enabled,
    intervalHours: body.intervalHours,
    retentionCount: body.retentionCount,
  });

  if (updated.enabled) {
    startBackupScheduler();
  } else {
    stopBackupScheduler();
  }

  return c.json({ ok: true, schedule: updated });
});

// ─── Backup Storage (Offsite) ─────────────────────────────────

app.get('/backup/storage', async (c) => {
  const config = readBackupStorageConfig();
  return c.json({
    provider: config.provider,
    bucket: config.bucket,
    endpoint: config.endpoint,
    configured: !!(config.bucket && config.endpoint),
  });
});

app.post('/backup/storage', async (c) => {
  const body = await c.req.json();
  const updated = writeBackupStorageConfig({
    provider: body.provider,
    bucket: body.bucket,
    endpoint: body.endpoint,
    accessKeyId: body.accessKeyId,
    secretAccessKey: body.secretAccessKey,
  });
  return c.json({ ok: true, provider: updated.provider, bucket: updated.bucket });
});

app.post('/backup/offsite/upload/:name', async (c) => {
  const { name } = c.req.param();
  const config = readBackupStorageConfig();
  if (config.provider === 'none') {
    return c.json({ ok: false, error: 'No offsite storage configured' }, 400);
  }

  const backupDir = getSubDir('backups');
  const fp = join(backupDir, name);
  if (!existsSync(fp)) {
    return c.json({ ok: false, error: 'Backup file not found' }, 404);
  }

  try {
    const content = readFileSync(fp);
    const storagePath = `business-os-backups/${name}`;

    if (config.provider === 'r2' || config.provider === 'b2') {
      const url = `${config.endpoint}/${config.bucket}/${storagePath}`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(content.length),
        },
        body: content,
      });
      if (!res.ok) {
        return c.json({ ok: false, error: `Upload failed: ${res.status} ${res.statusText}` }, 500);
      }
    }

    await addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `Offsite backup uploaded: ${name} → ${config.provider}`,
      type: 'info',
      color: 'teal',
    });

    return c.json({ ok: true, provider: config.provider, name });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

app.get('/backup/download/:name', async (c) => {
  const { name } = c.req.param();
  const fp = getBackupPath(name);
  if (!fp) {
    return c.json({ ok: false, error: 'Backup file not found' }, 404);
  }
  try {
    const content = readFileSync(fp);
    return c.newResponse(content, 200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Content-Length': String(content.length),
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Restore concurrency lock — one restore at a time
let restoreLock = false;
let restoreLastRun = 0;
const RESTORE_COOLDOWN_MS = 30_000;

app.post('/backup/restore-with-replay/:name', async (c) => {
  const { name } = c.req.param();

  if (restoreLock) {
    return c.json({ ok: false, error: 'A restore is already in progress. Wait for it to complete.' }, 429);
  }

  const now = Date.now();
  if (now - restoreLastRun < RESTORE_COOLDOWN_MS) {
    return c.json({ ok: false, error: `Please wait ${Math.ceil((RESTORE_COOLDOWN_MS - (now - restoreLastRun)) / 1000)}s before another restore.` }, 429);
  }

  const backupTs = getBackupTimestamp(name);
  if (!backupTs) {
    return c.json({ ok: false, error: 'Backup file not found' }, 404);
  }

  restoreLock = true;
  try {
    const restoreResult = await restoreBackup(name);
    if (!restoreResult.ok) {
      restoreLock = false;
      return c.json({ ok: false, error: `Restore failed: ${restoreResult.error}` }, 500);
    }

    const entries = getEntriesSince(backupTs);
    if (entries.length === 0) {
      restoreLastRun = Date.now();
      restoreLock = false;
      return c.json({ ok: true, message: 'Restored from backup — no journal entries to replay', filesRestored: 0, replayedEntries: 0, errors: [] });
    }

    const replayResult = replayJournalEntries(entries, getDataDir());

    await addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `Restored with replay: ${name}. Backup: ${backupTs}. Replayed ${replayResult.filesRestored} files from journal.`,
      type: 'info',
      color: 'teal',
    });

    return c.json({
      ok: true,
      message: `Restored from ${name} + replayed ${replayResult.filesRestored} files from operation journal`,
      filesRestored: replayResult.filesRestored,
      replayedEntries: entries.length,
      errors: replayResult.errors,
      backupTimestamp: backupTs,
    });
  } catch (e: any) {
    return c.json({ ok: false, error: `Restore failed: ${e.message}` }, 500);
  } finally {
    restoreLock = false;
    restoreLastRun = Date.now();
  }
});

app.get('/backup/journal', async (c) => {
  const stats = getJournalStats();
  return c.json({ ok: true, ...stats });
});

export default app;
