import { Hono } from 'hono';
import { setProviderKey, deleteProviderKey, hasProviderKey, listConfiguredProviders, hasAnyKeys } from '../keystore';
import { setDefaults, getDefaults, refreshProviders, getActiveProviderName } from '../ai/router';
import { updateContext } from '../ai/context';
import { readSettings, writeSettings, getDataSizeBytes, formatBytes, getDataDir, getSubDir, writeDefaults } from '../config';
import { getAgents, updateAgent, addLog, isDemoMode, wakeAgentsIfConfigured } from '../store';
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
  for (const p of ['anthropic', 'openai', 'gemini']) {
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
  const backupDir = getSubDir('backups');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = join(backupDir, `backup-${timestamp}.json`);

  const settings = readSettings();
  const defaults = getDefaults();
  const agents = await getAgents();

  const backupData = {
    backedUpAt: new Date().toISOString(),
    settings,
    defaults,
    agents: agents.map(a => ({
      id: a.id, name: a.name, role: a.role, model: a.model,
      status: a.status, tier: a.tier, departmentId: a.departmentId,
      autonomyLevel: a.autonomyLevel, dailyBudget: a.dailyBudget,
    })),
  };

  let tempFile = '';
  try {
    const json = JSON.stringify(backupData, null, 2);
    tempFile = backupFile + '.tmp.' + Date.now() + '.' + Math.random().toString(36).slice(2);
    writeFileSync(tempFile, json);
    renameSync(tempFile, backupFile);
    await addLog({
      timestamp: new Date().toLocaleTimeString(),
      department: 'System',
      message: `Backup created: ${backupFile}`,
      type: 'info',
      color: 'teal',
    });
    return c.json({ ok: true, path: backupFile });
  } catch (e: any) {
    try { unlinkSync(tempFile); } catch {}
    return c.json({ ok: false, error: e.message }, 500);
  }
});

app.get('/backup/list', async (c) => {
  const backupDir = getSubDir('backups');
  let files: { name: string; size: string; date: string }[] = [];
  try {
    const { readdirSync } = await import('fs');
    const names = readdirSync(backupDir).filter(f => f.endsWith('.json')).sort().reverse();
    const { statSync } = await import('fs');
    for (const name of names) {
      const stat = statSync(join(backupDir, name));
      files.push({ name, size: formatBytes(stat.size), date: stat.mtime.toISOString() });
    }
  } catch {}
  return c.json({ backups: files });
});

export default app;
