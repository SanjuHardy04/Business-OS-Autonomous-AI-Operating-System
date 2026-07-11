import { Hono } from 'hono';
import { createHandler } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { setProviderKey, deleteProviderKey, hasProviderKey, listConfiguredProviders, hasAnyKeys } from '../keystore';
import { setDefaults, getDefaults, refreshProviders, getActiveProviderName } from '../ai/router';
import { updateContext } from '../ai/context';
import { readSettings, writeSettings, getDataSizeBytes, formatBytes, getDataDir, getSubDir, writeDefaults } from '../config';
import { getAgents, updateAgent, addLog, isDemoMode, wakeAgentsIfConfigured } from '../store';
import { createBackup, listBackups, verifyBackup, restoreBackup, cleanupOldBackups, getBackupHealth, getBackupPath, getBackupTimestamp, resolveBackupPath, readBackupSchedule, writeBackupSchedule, readBackupStorageConfig, writeBackupStorageConfig, startBackupScheduler, stopBackupScheduler } from '../backup';
import { getEntriesSince, replayJournalEntries, getJournalStats, truncateJournal } from '../journal';
import { readFileSync, existsSync, writeFileSync, renameSync, unlinkSync } from 'fs';
import { join, basename } from 'path';

const app = new Hono();

/** Block path traversal in backup names (`../`, separators). Used at every backup endpoint. */
function assertValidBackupName(name: string): void {
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..') || name !== basename(name)) {
    throw ApiError.badRequest(`Invalid backup name (path traversal not allowed): ${name}`);
  }
}

// ─── AI Provider Keys ───────────────────────────────────────────

app.post('/keys', createHandler(async (c) => {
  const { provider, key } = await c.req.json();
  if (!provider || !key) {
    throw ApiError.badRequest('provider and key are required');
  }
  const validProviders = ['anthropic', 'openai', 'gemini'];
  if (!validProviders.includes(provider)) {
    throw ApiError.badRequest(`Invalid provider. Must be one of: ${validProviders.join(', ')}`);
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
}));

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

app.post('/restart-agents', createHandler(async (c) => {
  if (!hasAnyKeys()) {
    throw ApiError.badRequest('Add API keys in Settings before restarting agents');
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
}));

// ─── Backup ─────────────────────────────────────────────────────

app.post('/backup/run', createHandler(async (c) => {
  const result = await createBackup();
  await addLog({
    timestamp: new Date().toLocaleTimeString(),
    department: 'System',
    message: `Backup created: ${result.path}`,
    type: 'info',
    color: 'teal',
  });
  return c.json({ ok: true, path: result.path, size: result.size, hash: result.hash });
}));

app.get('/backup/list', async (c) => {
  const backups = listBackups();
  return c.json({ backups });
});

app.post('/backup/verify/:name', async (c) => {
  const { name } = c.req.param();
  assertValidBackupName(name);
  const result = verifyBackup(name);
  return c.json(result);
});

app.post('/backup/restore/:name', createHandler(async (c) => {
  const { name } = c.req.param();

  if (restoreLock) {
    throw ApiError.conflict('A restore is already in progress. Wait for it to complete.');
  }

  restoreLock = true;
  try {
    const result = await restoreBackup(name);
    if (!result.ok) {
      throw ApiError.badRequest(result.error || 'Restore failed');
    }
    return c.json(result);
  } finally {
    restoreLock = false;
    restoreLastRun = Date.now();
  }
}));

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

app.post('/backup/offsite/upload/:name', createHandler(async (c) => {
  const { name } = c.req.param();
  const config = readBackupStorageConfig();
  if (config.provider === 'none') {
    throw ApiError.badRequest('No offsite storage configured');
  }

  const backupDir = getSubDir('backups');
  const fp = resolveBackupPath(name);
  if (!fp || !existsSync(fp)) {
    throw ApiError.notFound('Backup file', name);
  }

  const content = readFileSync(fp);
  const storagePath = `business-os-backups/${name}`;

  if (config.provider === 'r2' || config.provider === 'b2') {
    const url = `${config.endpoint}/${config.bucket}/${storagePath}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120_000);
    const res = await fetch(url, {
      method: 'PUT',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(content.length),
      },
      body: content,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      throw ApiError.internal(`Upload failed: ${res.status} ${res.statusText}`);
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
}));

app.get('/backup/download/:name', createHandler(async (c) => {
  const { name } = c.req.param();
  assertValidBackupName(name);
  const fp = getBackupPath(name);
  if (!fp) {
    throw ApiError.notFound('Backup file', name);
  }
  const content = readFileSync(fp);
  return c.newResponse(content, 200, {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Content-Length': String(content.length),
  });
}));

// Restore concurrency lock — one restore at a time
let restoreLock = false;
let restoreLastRun = 0;
const RESTORE_COOLDOWN_MS = 30_000;

app.post('/backup/restore-with-replay/:name', createHandler(async (c) => {
  const { name } = c.req.param();
  assertValidBackupName(name);

  if (restoreLock) {
    throw ApiError.conflict('A restore is already in progress. Wait for it to complete.');
  }

  const now = Date.now();
  if (now - restoreLastRun < RESTORE_COOLDOWN_MS) {
    throw ApiError.conflict(`Please wait ${Math.ceil((RESTORE_COOLDOWN_MS - (now - restoreLastRun)) / 1000)}s before another restore.`);
  }

  const backupTs = getBackupTimestamp(name);
  if (!backupTs) {
    throw ApiError.notFound('Backup', name);
  }

  restoreLock = true;
  try {
    const restoreResult = await restoreBackup(name);
    if (!restoreResult.ok) {
      throw ApiError.internal(`Restore failed: ${restoreResult.error}`);
    }

    const entries = getEntriesSince(backupTs);
    if (entries.length === 0) {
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
  } finally {
    restoreLock = false;
    restoreLastRun = Date.now();
  }
}));

app.get('/backup/journal', async (c) => {
  const stats = getJournalStats();
  return c.json({ ok: true, ...stats });
});

export default app;
