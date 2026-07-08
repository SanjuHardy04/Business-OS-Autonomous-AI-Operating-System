import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { founderOnly } from './middleware/fortress';
import agents from './routes/agents';
import approvals from './routes/approvals';
import logs from './routes/logs';
import analytics from './routes/analytics';
import configRoutes from './routes/config';
import sops from './routes/sops';
import governance from './routes/governance';
import priority from './routes/priority';
import events from './routes/events';
import dashboard from './routes/dashboard';
import policy from './routes/policy';
import approvalSystem from './routes/approval-system';
import connections from './routes/connections';
import { env } from './env';
import { initDataDir } from './config';
import { initKeystore } from './keystore';
import { initConnectionsStore } from './connections/store';
import { startConnectionScheduler } from './connections/scheduler';
import { bootstrapFromDisk } from './bootstrap';
import { startBackupScheduler } from './backup';
import { startSopScheduler } from './sop/engine';
import { seedPolicies } from './policy/store';
import { seedData } from './policy/seeds';
import { seedApprovals } from './approval/seeds';
import { escalateStaleApprovals } from './approval/engine';
import trustRoutes from './routes/trust';
import { seedTrustProfiles } from './trust/store';
import { seedTrustProfiles as trustSeedData } from './trust/seeds';
import { runAllPromotionChecks } from './trust/engine';
import growthRoutes from './routes/growth';
import psycheRoutes from './routes/psyche';
import influencerRoutes from './routes/influencer';
import accountabilityRoutes from './routes/accountability';
import { seedProfiles as seedAccountability } from './accountability/store';
import { seedAccountabilityProfiles as accountabilitySeedData } from './accountability/seeds';
import { startScheduler as startAccountabilityScheduler } from './accountability/subscriber';
import knowledgeRoutes from './routes/knowledge';
import aiCostRoutes from './routes/ai-cost';
import sandboxRoutes from './routes/sandbox';
import hallucinationRoutes from './routes/hallucination';
import labRoutes from './routes/lab';
import { loadState } from './ai/lab/store';
import { seedPrompts } from './ai/lab/seeds';
import { setupLabScheduler } from './ai/lab/benchmark';
import { seedKnowledgeBase } from './knowledge/seeds';
import { setEmbeddingApiKey } from './knowledge/embedding';
import { decayConfidence } from './knowledge/sync';
import { serve } from '@hono/node-server';
import { onConfigWrite } from './config';
import { logDataWrite, truncateJournal } from './journal';

initDataDir();
initKeystore();
initConnectionsStore();
bootstrapFromDisk();

// Wire up the operation journal for zero-loss recovery
onConfigWrite((name, data) => logDataWrite(`config/${name}`, data));
truncateJournal();

startBackupScheduler();
startSopScheduler();
startConnectionScheduler();

seedPolicies(seedData).then(count => {
  if (count > 0) console.log(`[POLICY] Auto-seeded ${count} policies`);
  else console.log(`[POLICY] Policies already seeded`);
}).catch(e => {
  console.error('[POLICY] Auto-seed failed:', e?.message || e);
});

seedApprovals().then(count => {
  if (count > 0) console.log(`[APPROVAL] Auto-seeded ${count} approval requests`);
}).catch(e => {
  console.error('[APPROVAL] Auto-seed failed:', e?.message || e);
});

seedTrustProfiles(trustSeedData).then(count => {
  if (count > 0) console.log(`[TRUST] Auto-seeded ${count} trust profiles`);
  else console.log(`[TRUST] Trust profiles already seeded`);
}).catch(e => {
  console.error('[TRUST] Auto-seed failed:', e?.message || e);
});

seedAccountability(accountabilitySeedData).then(count => {
  if (count > 0) console.log(`[ACCOUNTABILITY] Auto-seeded ${count} profiles`);
  else console.log(`[ACCOUNTABILITY] Profiles already seeded`);
  startAccountabilityScheduler();
}).catch(e => {
  console.error('[ACCOUNTABILITY] Auto-seed failed:', e?.message || e);
  startAccountabilityScheduler();
});

setInterval(() => {
  escalateStaleApprovals().catch(() => {});
}, 600000);

seedKnowledgeBase().then(count => {
  if (count > 0) console.log(`[KNOWLEDGE] Auto-seeded ${count} knowledge entries`);
  else console.log(`[KNOWLEDGE] Already seeded`);
}).catch(e => {
  console.error('[KNOWLEDGE] Auto-seed failed:', e?.message || e);
});

setInterval(() => {
  decayConfidence().then(c => {
    if (c > 0) console.log(`[KNOWLEDGE] Decayed ${c} stale entries`);
  }).catch(() => {});
}, 86400000);

import { runScheduledChecks as runSandboxChecks } from './sandbox/orchestrator';

setInterval(() => {
  runSandboxChecks();
}, 60000);

import { getConfig as getHConfig } from './hallucination/store';
import { applyFeedbackAutoTune } from './hallucination/engine';
getHConfig();
console.log('[HALLUCINATION] System initialized');

setInterval(() => {
  try { applyFeedbackAutoTune(); } catch {}
}, 86400000);

setEmbeddingApiKey(process.env.OPENAI_API_KEY || null);

// Initialize Model Evaluation Lab
loadState();
const seededCount = seedPrompts();
if (seededCount > 0) console.log(`[LAB] Auto-seeded ${seededCount} benchmark prompts`);
else console.log('[LAB] Prompts already seeded');
setupLabScheduler();

// Run promotion/demotion checks every 5 minutes
setInterval(() => {
  runAllPromotionChecks().then(r => {
    if (r.promoted > 0 || r.demoted > 0) {
      console.log(`[TRUST] Auto-check: ${r.promoted} promoted, ${r.demoted} demoted (${r.checked} checked)`);
    }
  }).catch(() => {});
}, 300000);

const app = new Hono();

app.use('/*', cors());
app.use('/api/*', founderOnly);

app.get('/', (c) => c.json({ status: 'ok', service: 'aethos-api', storage: env.SUPABASE_URL ? 'supabase' : 'memory' }));

app.route('/api/agents', agents);
app.route('/api/approvals', approvals);
app.route('/api/logs', logs);
app.route('/api/analytics', analytics);
app.route('/api/config', configRoutes);
app.route('/api/sops', sops);
app.route('/api/governance', governance);
app.route('/api/priority', priority);
app.route('/api/events', events);
app.route('/api/dashboard', dashboard);
app.route('/api/policy', policy);
app.route('/api/approval-system', approvalSystem);
app.route('/api/connections', connections);
app.route('/api/trust', trustRoutes);
app.route('/api/growth', growthRoutes);
app.route('/api/psyche', psycheRoutes);
app.route('/api/influencer', influencerRoutes);
app.route('/api/accountability', accountabilityRoutes);
app.route('/api/knowledge', knowledgeRoutes);
app.route('/api/ai-cost', aiCostRoutes);
app.route('/api/sandbox', sandboxRoutes);
app.route('/api/hallucination', hallucinationRoutes);
app.route('/api/lab', labRoutes);

const port = env.PORT;

console.log(`Server running on http://localhost:${port}`);
console.log(`Storage: ${env.SUPABASE_URL ? 'Supabase' : 'In-Memory (fallback)'}`);
console.log(`Fortress mode: ${env.FOUNDER_MASTER_KEY ? 'ENABLED' : 'DISABLED (set FOUNDER_MASTER_KEY)'}`);

// Startup smoke test — validates dashboard pipeline on boot, not on first user click
import('./dashboard/aggregator').then(({ buildDashboardSummary }) => {
  buildDashboardSummary()
    .then(() => console.log('[DASHBOARD] Startup smoke test: ✅ Dashboard pipeline OK'))
    .catch((e: any) => {
      console.error('[DASHBOARD] Startup smoke test: ❌ Dashboard pipeline FAILED');
      console.error('[DASHBOARD] Startup smoke test error:', e?.stack || e?.message || e);
    });
}).catch((e: any) => {
  console.error('[DASHBOARD] Startup smoke test: ❌ Failed to import aggregator module');
  console.error('[DASHBOARD] Import error:', e?.stack || e?.message || e);
});

if (typeof Bun !== 'undefined') {
  try {
    Bun.serve({ fetch: app.fetch, port, development: false });
  } catch {
    Bun.serve({ fetch: app.fetch, port, development: false });
  }
} else {
  try {
    serve({ fetch: app.fetch, port });
  } catch {
    serve({ fetch: app.fetch, port });
  }
}

process.on('uncaughtException', (err) => {
  console.error('[SERVER] Uncaught exception:', err?.message || String(err));
});

export default app;
