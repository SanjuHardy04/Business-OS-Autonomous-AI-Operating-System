import { DAY_MS, FIVE_MINUTES_MS, MINUTE_MS } from './constants';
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
import ingestRoutes from './routes/ingest';

const _appTimers: Set<ReturnType<typeof setInterval>> = new Set();
import governance from './routes/governance';
import priority from './routes/priority';
import events from './routes/events';
import dashboard from './routes/dashboard';
import policy from './routes/policy';
import approvalSystem from './routes/approval-system';
import connections from './routes/connections';
import { env } from './env';
import { initDataDir } from './config';
import { agentConfigStore } from './agents/agent-config-store';
import { agentConfigRoutes } from './routes/agent-config';
import { seedAgentConfigs } from './agents/agent-config-seeds';
import { seedPersonalityProfiles } from './agents/personality-seeds';
import { sessionManager } from './agents';
import { agentSessionRoutes } from './routes/agent-sessions';
import { agentQueueRoutes } from './routes/agent-queue';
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
import { initCommunicationsHub, shutdownCommunicationsHub } from './communications-hub';
import { initTaskEngine, shutdownTaskEngine, createRoutes as createTaskRoutes } from './tasks';
import { initUnitEconomics, shutdownUnitEconomics } from './unit-economics';
import { initDevilsAdvocate, shutdownDevilsAdvocate } from './devils-advocate';
import { initIrreversibleGuard, shutdownIrreversibleGuard } from './irreversible-guard';
import { initFounderInsurance, shutdownFounderInsurance } from './founder-insurance';
import { initFounderAbsence, shutdownFounderAbsence } from './founder-absence';
import { initAcquisitionReadiness, shutdownAcquisitionReadiness } from './acquisition-readiness';
import contractRoutes from './routes/contract';
import trustRoutes from './routes/trust';
import { seedTrustProfiles } from './trust/store';
import { seedTrustProfiles as trustSeedData } from './trust/seeds';
import { runAllPromotionChecks } from './trust/engine';
import growthRoutes from './routes/growth';
import psycheRoutes from './routes/psyche';
import influencerRoutes from './routes/influencer';
import accountabilityRoutes from './routes/accountability';
import killSwitchRoutes from './routes/kill-switch';
import { initKillSwitch } from './kill-switch';
import departmentInstructionsRoutes from './routes/department-instructions';
import { init as initDeptInstructions, seedAll as seedDeptInstructions } from './department-instructions';
import { initComm, seedDefaultAgents as seedCommAgents, seedDefaultContexts as seedCommContexts, shutdownComm } from './comm';
import { seedProfiles as seedAccountability } from './accountability/store';
import { seedAccountabilityProfiles as accountabilitySeedData } from './accountability/seeds';
import { startScheduler as startAccountabilityScheduler } from './accountability/subscriber';
import knowledgeRoutes from './routes/knowledge';
import graphifyRoutes from './routes/graphify';
import memoryRoutes from './routes/memory';
import aiCostRoutes from './routes/ai-cost';
import sandboxRoutes from './routes/sandbox';
import sandboxSecurityRoutes from './routes/sandbox-security';
import trustCustomerRoutes from './routes/trust-customer';
import hallucinationRoutes from './routes/hallucination';
import qaRoutes, { initQAEngine } from './routes/qa';
import labRoutes from './routes/lab';
import { loadState } from './ai/lab/store';
import { seedPrompts } from './ai/lab/seeds';
import { setupLabScheduler } from './ai/lab/benchmark';
import { seedKnowledgeBase } from './knowledge/seeds';
import { setEmbeddingApiKey } from './knowledge/embedding';
import { decayConfidence } from './knowledge/sync';
import { serve } from '@hono/node-server';
import { onConfigWrite, BUSINESS_OS_DIR } from './config';
import { logDataWrite, truncateJournal } from './journal';
import promptsRoutes from './routes/prompts';
import observabilityRoutes from './routes/observability';
import { traceMiddleware, w3cTraceMiddleware } from './middleware/trace';
import { rateLimitMiddleware } from './middleware/rate-limiter';
import { responseCacheMiddleware } from './middleware/response-cache';
import { otelAutoInstrument } from './observability/auto-instrumentation';
import { initLogger, logger } from './observability/logger';
import { classifyError as classifyObservabilityError } from './observability/error-classifier';
import { fireAlert } from './observability/alerts';
import { startMetricsCollection as startObsMetrics, stopMetricsCollection as stopObsMetrics } from './observability/metrics';
import { observabilityConfig } from './observability/config';
import { rehydrateFromDisk, startRetentionScheduler, updateTraceConfig } from './observability/tracing';
import { initOtel, shutdownOtel, configureOtel } from './observability/otel';
import { initCentralLogging, shutdownCentralLogging, startPrometheusServer, stopPrometheusServer, startResourceMonitor, stopResourceMonitor, initOtelMetrics, startOtelMetricsExport, stopOtelMetrics, startAlertRuleEngine, stopAlertRuleEngine } from './observability/index';
import psycheEngineRoutes from './routes/psyche-engine';
import acquisitionRoutes from './routes/acquisition';
import resilienceRoutes from './routes/resilience';
import { bootstrapResilienceDepartment } from './resilience';
import toolDiscoveryRoutes from './routes/tool-discovery';
import agenticCacheRoutes from './routes/agentic-cache';
import agentBusRoutes from './routes/agent-bus';
import crossFrameworkBridgeRoutes from './routes/cross-framework-bridge';
import frameworkAdapterRoutes from './routes/framework-adapters';
import toolCompositionRoutes from './routes/tool-composition';
import parallelToolsRoutes from './routes/parallel-tools';
import costAwareSchedulerRoutes from './routes/cost-aware-scheduler';
import blueprintMarketplaceRoutes from './routes/blueprint-marketplace';
import agentMeshRoutes from './routes/agent-mesh';
import agentVersionRoutes from './routes/agent-version';
import agentPersonalityRoutes from './routes/agent-personality';
import multiModalRoutes from './routes/multimodal';
import tokenCompressionRoutes from './routes/token-compression';
import providerFusionRoutes from './routes/provider-fusion';
import { fusionEngine } from './agents/advanced/provider-fusion';
import { getProvider, getActiveProvider } from './ai/router';

// Wire the fusion engine singleton to real providers (config-gated at runtime via FusionConfig.enabled).
fusionEngine.configure({
  resolveProvider: (name: string) => getProvider(name),
  synthesize: async (_prompt: string, parts: string[], system?: string) => {
    const active = getActiveProvider();
    if (!active) return parts.join('\n\n');
    const resp = await active.generate(
      `Synthesize these provider responses into one concise answer:\n\n${parts.join('\n\n')}`,
      system,
    );
    return resp?.content ?? parts.join('\n\n');
  },
});
import cronSchedulerRoutes from './routes/cron-scheduler';
import scheduleDefinitionRoutes from './routes/schedules';
import alwaysOnRoutes from './routes/always-on';
import eventTriggersRoutes from './routes/event-triggers';
import { approvalDashboardRoutes } from './routes/approval-dashboard';
import { reviewBoardRoutes } from './routes/review-board';
import teamTemplateRoutes from './routes/team-templates';
import abTestingRoutes from './routes/ab-testing';
import agentAnalyticsRoutes from './routes/agent-analytics';
import taskDecompositionRoutes from './routes/task-decomposition';
import agentWorkspaceRoutes from './routes/agent-workspace';
import agentHealthRoutes from './routes/agent-health';
import agentArenaRoutes from './routes/agent-arena';
import akariDmRoutes from './routes/akari-dm';
import nocoBuilderRoutes from './routes/nocobase-builder';
import anomalyDetectionRoutes from './routes/anomaly-detection';
import costAnalyticsRoutes from './routes/cost-analytics';
import apiGatewayRoutes, { handleWsOpen, handleWsMessage, handleWsClose } from './routes/api-gateway';
import voiceRoutes, { handleVoiceWsOpen, handleVoiceWsMessage, handleVoiceWsClose } from './routes/voice';
import generativeUiRoutes from './routes/generative-ui';
import agentUiRoutes from './routes/agent-ui';
import serviceRegistryRoutes from './routes/service-registry';
import multiTenantRoutes from './routes/multi-tenant';
import disasterRecoveryRoutes from './routes/disaster-recovery';
import complianceRoutes from './routes/compliance';
import quotaRoutes from './routes/quotas';
import evolveRoutes from './routes/evolve';
import multiChannelGatewayRoutes from './routes/multi-channel-gateway';
import researchAgentRoutes from './routes/research-agent';
import llmCouncilRoutes from './routes/llm-council';
import ragDiagnosticsRoutes from './routes/rag-diagnostics';
import dagRoutes from './agents/pipelines/dag-routes';
import workflowComposerRoutes from './routes/workflow-composer';
import tunnelRoutes from './routes/tunnel';

initDataDir();
initKeystore();
initConnectionsStore();
initKillSwitch();
initDeptInstructions(join(BUSINESS_OS_DIR, 'department-instructions'));
initQAEngine(join(BUSINESS_OS_DIR, 'qa'));
agentConfigStore.init();
sessionManager.ready();
const commServices = initComm(BUSINESS_OS_DIR);
const { routes: communicationsHubRoutes } = initCommunicationsHub(BUSINESS_OS_DIR);
initTaskEngine().then(() => {
  const tasksRoutes = createTaskRoutes();
  app.route('/api/tasks', tasksRoutes);
});
initUnitEconomics(BUSINESS_OS_DIR).then(({ routes: unitEconomicsRoutes }) => {
  app.route('/api/unit-economics', unitEconomicsRoutes);
});
initDevilsAdvocate(BUSINESS_OS_DIR).then(({ routes: devilsAdvocateRoutes }) => {
  app.route('/api/devils-advocate', devilsAdvocateRoutes);
});
initIrreversibleGuard(BUSINESS_OS_DIR).then(({ routes: irreversibleGuardRoutes }) => {
  app.route('/api/irreversible-guard', irreversibleGuardRoutes);
});
initFounderInsurance(BUSINESS_OS_DIR).then(({ routes: founderInsuranceRoutes }) => {
  app.route('/api/founder-insurance', founderInsuranceRoutes);
});
initFounderAbsence(BUSINESS_OS_DIR).then(({ routes: founderAbsenceRoutes }) => {
  app.route('/api/founder-absence', founderAbsenceRoutes);
});
bootstrapFromDisk();

// Wire up the operation journal for zero-loss recovery
onConfigWrite((name, data) => logDataWrite(`config/${name}`, data));
truncateJournal();

// Observability system init
if (observabilityConfig.OBSERVABILITY_ENABLED) {
  initLogger();
  startObsMetrics();
  initCentralLogging();

  // Initialize tracing system
  try {
    updateTraceConfig({ enabled: true });
    const rehydrated = rehydrateFromDisk();
    if (rehydrated.spansLoaded > 0) {
      logger.info('TRACING', `Rehydrated ${rehydrated.spansLoaded} spans, ${rehydrated.tracesReconstructed} traces from disk`);
    }
    startRetentionScheduler();
    logger.info('TRACING', 'System initialized');
  } catch (e: any) {
    logger.error('[TRACING] Init failed:', e?.message || e);
  }

  // Initialize OpenTelemetry SDK
  try {
    configureOtel({
      enabled: observabilityConfig.OTEL_ENABLED,
      endpoint: observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT,
      serviceName: observabilityConfig.OTEL_SERVICE_NAME,
      sampleRate: observabilityConfig.OTEL_SAMPLE_RATE,
    });
    if (initOtel()) {
      logger.info('OTEL', `SDK initialized — exporting to ${observabilityConfig.OTEL_EXPORTER_OTLP_ENDPOINT}`);
    }
  } catch (e: any) {
    logger.error('[OTEL] Init failed:', e?.message || e);
  }

  // Start Prometheus metrics endpoint
  if (observabilityConfig.METRICS_PROMETHEUS) {
    startPrometheusServer().catch(e => logger.error('[PROMETHEUS] Failed to start:', e?.message || e));
  }

  // Start resource monitor
  if (observabilityConfig.METRICS_ENABLE_RESOURCE_MONITOR) {
    startResourceMonitor(observabilityConfig.METRICS_RESOURCE_INTERVAL_MS);
    logger.info('RESOURCES', `Monitor started (interval: ${observabilityConfig.METRICS_RESOURCE_INTERVAL_MS}ms)`);
  }

  // Initialize OTel Metrics SDK bridge and periodic export
  if (observabilityConfig.OTEL_ENABLED && observabilityConfig.OTEL_METRICS_ENABLED) {
    if (initOtelMetrics()) {
      startOtelMetricsExport(observabilityConfig.OTEL_METRICS_EXPORT_INTERVAL_MS);
      logger.info('OTEL-METRICS', 'Metrics bridge started');
    }
  }

  // Start alert rule engine
  if (observabilityConfig.METRICS_ENABLE_ALERT_RULES) {
    startAlertRuleEngine(observabilityConfig.ALERT_RULES_EVAL_INTERVAL_MS);
    logger.info('ALERT-RULES', `Engine started (eval: ${observabilityConfig.ALERT_RULES_EVAL_INTERVAL_MS}ms)`);
  }

  logger.info('OBSERVABILITY', 'System initialized');
}

startBackupScheduler();
startSopScheduler();
startConnectionScheduler();

// ─── Loop Workers Init ──────────────────────────────────────────────────
function startLoopWorkers(): void {
  try {
    loopWorkersManager.registerWorker('monitoring-loop', createMonitoringLoopTask(), 30_000);
    loopWorkersManager.registerWorker('queue-processor', createQueueProcessorTask({ maxConcurrent: 3 }), 5_000);
    loopWorkersManager.registerWorker('anomaly-detector', createAnomalyDetectorTask(), 60_000);
    loopWorkersManager.registerWorker('agent-heartbeat', createAgentHeartbeatTask(), 10_000);

    loopWorkersManager.start();
    logger.info('LOOP-WORKERS', '4 workers registered and started');
  } catch (err) {
    logger.error('LOOP-WORKERS', 'Failed to start loop workers', { error: (err as Error)?.message });
  }
}

seedPolicies(seedData).then(count => {
  if (count > 0) logger.info('POLICY', `Auto-seeded ${count} policies`);
  else logger.info('POLICY', 'Policies already seeded');
}).catch(e => {
  logger.error('[POLICY] Auto-seed failed:', e?.message || e);
});

seedApprovals().then(count => {
  if (count > 0) logger.info('APPROVAL', `Auto-seeded ${count} approval requests`);
}).catch(e => {
  logger.error('[APPROVAL] Auto-seed failed:', e?.message || e);
});

seedTrustProfiles(trustSeedData).then(count => {
  if (count > 0) logger.info('TRUST', `Auto-seeded ${count} trust profiles`);
  else logger.info('TRUST', 'Trust profiles already seeded');
}).catch(e => {
  logger.error('[TRUST] Auto-seed failed:', e?.message || e);
});

seedAccountability(accountabilitySeedData).then(count => {
  if (count > 0) logger.info('ACCOUNTABILITY', `Auto-seeded ${count} profiles`);
  else logger.info('ACCOUNTABILITY', 'Profiles already seeded');
  startAccountabilityScheduler();
}).catch(e => {
  logger.error('[ACCOUNTABILITY] Auto-seed failed:', e?.message || e);
  startAccountabilityScheduler();
});

_appTimers.add(setInterval(() => {
  escalateStaleApprovals().catch(e => logger.warn('[INDEX] escalateStaleApprovals failed', (e as Error)?.message));
}, 600000));

seedKnowledgeBase().then(count => {
  if (count > 0) logger.info('KNOWLEDGE', `Auto-seeded ${count} knowledge entries`);
  else logger.info('KNOWLEDGE', 'Already seeded');
}).catch(e => {
  logger.error('[KNOWLEDGE] Auto-seed failed:', e?.message || e);
});

seedDeptInstructions().then(({ success, failed }) => {
  if (success > 0) logger.info('DEPT-INSTRUCTIONS', `Auto-seeded ${success} departments (${failed} failed)`);
  else logger.info('DEPT-INSTRUCTIONS', 'Already seeded');
}).catch(e => {
  logger.error('[DEPT-INSTRUCTIONS] Auto-seed failed:', e?.message || e);
});

const commAgentCount = seedCommAgents();
if (commAgentCount > 0) logger.info('COMM', `Auto-seeded ${commAgentCount} comm agents`);
const commContextCount = seedCommContexts();
if (commContextCount > 0) logger.info('COMM', `Auto-seeded ${commContextCount} seed contexts`);

const personalitySeedCount = seedPersonalityProfiles();
if (personalitySeedCount > 0) logger.info('PERSONALITY', `Auto-seeded ${personalitySeedCount} personality profiles`);

const agentConfigSeedCount = seedAgentConfigs();
if (agentConfigSeedCount > 0) logger.info('AGENT-CONFIG', `Auto-seeded ${agentConfigSeedCount} agent configs`);

_appTimers.add(setInterval(() => {
  decayConfidence().then(c => {
    if (c > 0) logger.info('KNOWLEDGE', `Decayed ${c} stale entries`);
  }).catch(e => logger.warn('[INDEX] decayConfidence failed', (e as Error)?.message));
}, DAY_MS));

import { runScheduledChecks as runSandboxChecks } from './sandbox/orchestrator';

_appTimers.add(setInterval(() => {
runSandboxChecks();
  }, MINUTE_MS));

import { getConfig as getHConfig } from './hallucination/store';
import { applyFeedbackAutoTune } from './hallucination/engine';
getHConfig();
logger.info('HALLUCINATION', 'System initialized');

_appTimers.add(setInterval(() => {
  try { applyFeedbackAutoTune(); } catch (e) { logger.error('[INDEX] applyFeedbackAutoTune failed', (e as Error)?.message); }
}, DAY_MS));

setEmbeddingApiKey(process.env.OPENAI_API_KEY || null);

import { acquireLock, releaseLock } from './memory/lock';
import { runMigrations } from './memory/migration';
import { startMetricsCollection } from './memory/metrics';
import { pruneStaleWorkingMemories } from './memory/working';
import { runConsolidation } from './memory/consolidation';

// Memory System — lock, migrate, init
const hasLock = acquireLock();
if (!hasLock) {
  logger.warn('MEMORY', 'Could not acquire file lock — another instance may be running');
}
logger.info('MEMORY', `File lock ${hasLock ? 'acquired' : 'skipped'}`);

runMigrations();
startMetricsCollection();

// Initialize Memory System
import('./memory/working').then(w => {
  w.createOrUpdateWorkingMemory('system');
  logger.info('MEMORY', 'Working memory initialized');
}).catch(e => logger.error('[MEMORY] Working memory init failed:', e?.message || e));

import('./memory/episodic').then(e => {
  logger.info('MEMORY', 'Episodic memory ready');
}).catch(e => logger.error('[MEMORY] Episodic init failed:', e?.message || e));

import('./memory/semantic').then(s => {
  logger.info('MEMORY', 'Semantic memory ready');
}).catch(e => logger.error('[MEMORY] Semantic init failed:', e?.message || e));

import('./memory/consolidation').then(c => {
  c.runConsolidation().then(stats => {
    logger.info('MEMORY', `Startup consolidation: ${stats.episodesProcessed} episodes, ${stats.factsExtracted} facts extracted`);
    }).catch(e => logger.warn('[INDEX] Consolidation run failed', (e as Error)?.message));
  }).catch(e => logger.error('[MEMORY] Consolidation init failed:', e?.message || e));

// Scheduled: consolidate every 6 hours (21,600,000 ms)
const CONSOLIDATION_INTERVAL_MS = 6 * 60 * 60 * 1000;
_appTimers.add(setInterval(() => {
  runConsolidation().then(stats => {
    if (stats.episodesProcessed > 0 || stats.factsExtracted > 0) {
      logger.info('MEMORY', `Scheduled consolidation: ${stats.episodesProcessed} episodes, ${stats.factsExtracted} facts`);
    }
  }).catch(e => logger.warn('[INDEX] Scheduled consolidation failed', (e as Error)?.message));
}, CONSOLIDATION_INTERVAL_MS));

// Scheduled: prune stale working memories every 30 minutes
const PRUNE_INTERVAL_MS = 30 * 60 * 1000;
_appTimers.add(setInterval(() => {
  const pruned = pruneStaleWorkingMemories();
  if (pruned > 0) {
    logger.info('MEMORY', `Pruned ${pruned} stale working memories`);
  }
}, PRUNE_INTERVAL_MS));

export function shutdown(): void {
  for (const timer of _appTimers) {
    clearInterval(timer);
  }
  _appTimers.clear();
  stopPrometheusServer().catch(() => {});
  stopResourceMonitor();
  stopOtelMetrics();
  stopAlertRuleEngine();
  stopObsMetrics();
  shutdownOtel().catch(e => logger.warn('[INDEX] shutdownOtel failed', (e as Error)?.message));
  shutdownBrowserSystem();
  shutdownCommunicationsHub();
  shutdownTaskEngine();
  shutdownDevilsAdvocate();
  shutdownIrreversibleGuard();
  shutdownFounderInsurance();
  shutdownFounderAbsence();
  shutdownAcquisitionReadiness();
  shutdownComm();
  shutdownScheduler();
  releaseLock();
}

process.on('exit', () => shutdown());
process.on('SIGINT', () => { shutdown(); process.exit(0); });
process.on('SIGTERM', () => { shutdown(); process.exit(0); });

// Initialize Model Evaluation Lab
loadState();
const seededCount = seedPrompts();
if (seededCount > 0) logger.info('LAB', `Auto-seeded ${seededCount} benchmark prompts`);
else logger.info('LAB', 'Prompts already seeded');
setupLabScheduler();

// Run promotion/demotion checks every 5 minutes
_appTimers.add(setInterval(() => {
  runAllPromotionChecks().then(r => {
    if (r.promoted > 0 || r.demoted > 0) {
      logger.info('TRUST', `Auto-check: ${r.promoted} promoted, ${r.demoted} demoted (${r.checked} checked)`);
    }
  }).catch(e => logger.warn('[INDEX] runAllPromotionChecks failed', (e as Error)?.message));
}, FIVE_MINUTES_MS));

bootstrapResilienceDepartment();

import { initScheduler, shutdownScheduler } from './scheduler';
const { engine: schedulerEngine } = initScheduler();
logger.info('SCHEDULER', 'Cron scheduler initialized');

const app = new Hono();

const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];
app.route('/ingest', ingestRoutes);

app.use('/*', cors({
  origin: corsOrigins,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-Founder-Key', 'X-Observability-Key', 'X-Trace-Id', 'X-Request-Timestamp', 'X-Request-Signature'],
  maxAge: 86400,
}));
app.use('/api/*', founderOnly);
app.use('/api/observability/*', traceMiddleware);
app.use('/api/*', w3cTraceMiddleware);
app.use('/api/*', otelAutoInstrument);
app.use('/api/*', rateLimitMiddleware);
app.use('/api/*', responseCacheMiddleware);

const startTime = Date.now();
app.get('/', (c) => c.json({ status: 'ok', service: 'aethos-api', storage: env.SUPABASE_URL ? 'supabase' : 'memory' }));
app.get('/health', (c) => c.json({ status: 'ok', uptime: Date.now() - startTime, timestamp: new Date().toISOString() }));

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
app.route('/api/contract', contractRoutes);
const { routes: acquisitionReadinessRoutes } = initAcquisitionReadiness();
app.route('/api/acquisition-readiness', acquisitionReadinessRoutes);
app.route('/api/trust', trustRoutes);
app.route('/api/growth', growthRoutes);
app.route('/api/psyche', psycheRoutes);
app.route('/api/influencer', influencerRoutes);
app.route('/api/accountability', accountabilityRoutes);
app.route('/api/trust-customer', trustCustomerRoutes);
app.route('/api/psyche-engine', psycheEngineRoutes);
app.route('/api/acquisition', acquisitionRoutes);
app.route('/api/knowledge', knowledgeRoutes);
app.route('/api/graphify', graphifyRoutes);
app.route('/api/ai-cost', aiCostRoutes);
app.route('/api/memory', memoryRoutes);
app.route('/api/sandbox', sandboxRoutes);
app.route('/api/sandbox-security', sandboxSecurityRoutes);
app.route('/api/qa', qaRoutes);
app.route('/api/hallucination', hallucinationRoutes);
app.route('/api/lab', labRoutes);
app.route('/api/observability', observabilityRoutes);
app.route('/api/prompts', promptsRoutes);
app.route('/api/kill-switch', killSwitchRoutes);
app.route('/api/department-instructions', departmentInstructionsRoutes);
app.route('/api/resilience', resilienceRoutes);
import { createCommRouter } from './routes/comm';
app.route('/api/comm', createCommRouter(commServices));
app.route('/api/communications-hub', communicationsHubRoutes);
import mcpRoutes from './routes/mcp';
import { initMcpStores } from './mcp/store';
import { discoverServers, startHealthChecks } from './mcp/registry';
import { startHotReload } from './mcp/hot-reload';
import browserRoutes from './routes/browser';
import { initBrowserSystem, shutdownBrowserSystem } from './browser';
import orchestratorRoutes from './routes/orchestrator';
import toolRoutes, { initDescriptorRegistry } from './routes/tools';
import fineTuneRoutes from './routes/fine-tune';
import { initOrchestrator } from './routes/orchestrator';
app.route('/api/mcp', mcpRoutes);
app.route('/api/browser', browserRoutes);
initMcpStores();
discoverServers().catch(e => logger.warn('[MCP] Discovery failed', (e as Error)?.message));
startHealthChecks();
startHotReload();
initBrowserSystem().then(ready => {
  if (ready) logger.info('BROWSER', 'System initialized at startup');
}).catch(e => logger.error('[BROWSER] Startup init failed:', (e as Error)?.message));

import { join } from 'path';
initOrchestrator(join(BUSINESS_OS_DIR, 'orchestrator'));
app.route('/api/orchestrator', orchestratorRoutes);

initDescriptorRegistry();
app.route('/api/tools', toolRoutes);
app.route('/api/fine-tune', fineTuneRoutes);
app.route('/api/agent-config', agentConfigRoutes);
app.route('/api/agent-sessions', agentSessionRoutes);
app.route('/api/agent-queue', agentQueueRoutes);
app.route('/api/tool-discovery', toolDiscoveryRoutes);
app.route('/api/agentic-cache', agenticCacheRoutes);
app.route('/api/agent-bus', agentBusRoutes);
app.route('/api/cross-framework-bridge', crossFrameworkBridgeRoutes);
app.route('/api/framework-adapters', frameworkAdapterRoutes);
app.route('/api/tool-composition', toolCompositionRoutes);
app.route('/api/parallel-tools', parallelToolsRoutes);
app.route('/api/cost-aware-scheduler', costAwareSchedulerRoutes);
app.route('/api/blueprint-marketplace', blueprintMarketplaceRoutes);
app.route('/api/agent-mesh', agentMeshRoutes);
app.route('/api/agent-version', agentVersionRoutes);
app.route('/api/agent-personality', agentPersonalityRoutes);
app.route('/api/multimodal', multiModalRoutes);
app.route('/api/token-compression', tokenCompressionRoutes);
app.route('/api/provider-fusion', providerFusionRoutes);
app.route('/api/cron-scheduler', cronSchedulerRoutes);
app.route('/api/schedules', scheduleDefinitionRoutes);
app.route('/api/always-on', alwaysOnRoutes);
app.route('/api/event-triggers', eventTriggersRoutes);
app.route('/api/approval-dashboard', approvalDashboardRoutes);
app.route('/api/review-board', reviewBoardRoutes);
app.route('/api/team-templates', teamTemplateRoutes);
app.route('/api/tunnel', tunnelRoutes);
app.route('/api/ab-testing', abTestingRoutes);
app.route('/api/agent-analytics', agentAnalyticsRoutes);
app.route('/api/task-decomposition', taskDecompositionRoutes);
app.route('/api/agent-workspace', agentWorkspaceRoutes);
app.route('/api/agent-health', agentHealthRoutes);
app.route('/api/agent-arena', agentArenaRoutes);
app.route('/api/akari-dm', akariDmRoutes);
app.route('/api/nocobase-builder', nocoBuilderRoutes);
app.route('/api/anomaly-detection', anomalyDetectionRoutes);
app.route('/api/cost-analytics', costAnalyticsRoutes);
app.route('/api/gateway', apiGatewayRoutes);
app.route('/api/voice', voiceRoutes);
app.route('/api/generative-ui', generativeUiRoutes);
app.route('/api/agent-ui', agentUiRoutes);
app.route('/api/service-registry', serviceRegistryRoutes);
app.route('/api/multi-tenant', multiTenantRoutes);
app.route('/api/disaster-recovery', disasterRecoveryRoutes);
app.route('/api/compliance', complianceRoutes);
app.route('/api/quotas', quotaRoutes);
app.route('/api/evolve', evolveRoutes);
app.route('/api/multi-channel-gateway', multiChannelGatewayRoutes);
app.route('/api/research-agent', researchAgentRoutes);
app.route('/api/llm-council', llmCouncilRoutes);
app.route('/api/rag-diagnostics', ragDiagnosticsRoutes);
app.route('/api/pipelines/dag', dagRoutes);
app.route('/api/workflow-composer', workflowComposerRoutes);
import saasBridgeRoutes from './routes/saas-bridge';
import petRoutes from './routes/pet';
import trajectoryRoutes from './routes/trajectory';
import blueprintCatalogRoutes from './routes/blueprint-catalog';
import skillsRoutes from './routes/skills';
import shieldRoutes from './routes/shields';
import loopWorkersRoutes from './routes/loop-workers';
import { loopWorkersManager } from './agents/loop-workers/manager';
import { createMonitoringLoopTask } from './agents/loop-workers/workers/monitoring-loop';
import { createQueueProcessorTask } from './agents/loop-workers/workers/queue-processor';
import { createAnomalyDetectorTask } from './agents/loop-workers/workers/anomaly-detector';
import { createAgentHeartbeatTask } from './agents/loop-workers/workers/agent-heartbeat';
app.route('/api/saas-bridge', saasBridgeRoutes);
app.route('/api/pet', petRoutes);
app.route('/api/trajectory', trajectoryRoutes);
app.route('/api/blueprint-catalog', blueprintCatalogRoutes);
app.route('/api/skills', skillsRoutes);
app.route('/api/shields', shieldRoutes);
app.route('/api/loop-workers', loopWorkersRoutes);

const port = env.PORT;

logger.info('SERVER', `Server running on http://localhost:${port}`);
logger.info('SERVER', `Storage: ${env.SUPABASE_URL ? 'Supabase' : 'In-Memory (fallback)'}`);
logger.info('SERVER', `Fortress mode: ${env.FOUNDER_MASTER_KEY ? 'ENABLED' : 'DISABLED (set FOUNDER_MASTER_KEY)'}`);

// Startup smoke test — validates dashboard pipeline on boot, not on first user click
import('./dashboard/aggregator').then(({ buildDashboardSummary }) => {
  buildDashboardSummary()
    .then(() =>       logger.info('DASHBOARD', 'Startup smoke test: Dashboard pipeline OK'))
    .catch((e: any) => {
      logger.error('DASHBOARD', 'Startup smoke test: Dashboard pipeline FAILED');
      logger.error('DASHBOARD', 'Startup smoke test error', { error: e?.stack || e?.message || e });
    });
}).catch((e: any) => {
  logger.error('DASHBOARD', 'Startup smoke test: Failed to import aggregator module');
  logger.error('DASHBOARD', 'Import error', { error: e?.stack || e?.message || e });
});

function startServer(): void {
  const bind = (p: number) => {
    if (typeof Bun !== 'undefined') {
      (Bun as any).serve({
        fetch(req: Request, server: any) {
          const url = new URL(req.url);
          const wsMatch = url.pathname.match(/^\/api\/gateway\/ws\/(.+)$/);
          if (wsMatch) {
            const agentId = wsMatch[1];
            if (server.upgrade(req, { data: { agentId, kind: 'gateway' } })) return new Response();
          }
          const voiceWsMatch = url.pathname.match(/^\/api\/voice\/ws\/(.+)$/);
          if (voiceWsMatch) {
            const agentId = voiceWsMatch[1];
            if (server.upgrade(req, { data: { agentId, kind: 'voice' } })) return new Response();
          }
          return app.fetch(req);
        },
        websocket: {
          open(ws: any) {
            if (ws.data?.kind === 'voice') handleVoiceWsOpen(ws);
            else handleWsOpen(ws);
          },
          message(ws: any, message: any) {
            if (ws.data?.kind === 'voice') handleVoiceWsMessage(ws, message);
            else handleWsMessage(ws, message);
          },
          close(ws: any) {
            if (ws.data?.kind === 'voice') handleVoiceWsClose(ws);
            else handleWsClose(ws);
          },
        },
        port: p,
        development: false,
      });
    } else {
      serve({ fetch: app.fetch, port: p });
    }
  };

  try {
    bind(port);
    logger.info('SERVER', `Listening on port ${port}`);
  } catch (err: any) {
    const msg = err?.message || String(err);
    const portInUse = /address in use|EADDRINUSE|already in use/i.test(msg);
    logger.error('SERVER', `Failed to bind port ${port}`, { error: msg });

    // Real survival value: only retry when the port is actually occupied, and then on a
    // different (free) port. Retrying the identical call just re-throws the same error.
    if (portInUse && typeof Bun !== 'undefined') {
      const fallbackPort = port + 1;
      try {
        bind(fallbackPort);
        logger.info('SERVER', `Port ${port} in use — listening on fallback port ${fallbackPort}`);
        return;
      } catch (err2: any) {
        logger.error('SERVER', `Fallback port ${fallbackPort} also failed`, { error: err2?.message || err2 });
      }
    }

    if (observabilityConfig.OBSERVABILITY_ENABLED) {
      fireAlert('server_start_failed', 'critical', `Server failed to bind port ${port}: ${msg}`);
    }
    process.exit(1);
  }
}

startServer();

process.on('uncaughtException', (err) => {
  logger.error('SERVER', 'Uncaught exception', { error: err?.message || String(err) });
  if (observabilityConfig.OBSERVABILITY_ENABLED) {
    classifyObservabilityError(err, 'server');
    fireAlert('uncaught_exception', 'critical', `Uncaught exception: ${err?.message || String(err)}`);
  }
});

process.on('unhandledRejection', (reason) => {
  logger.error('SERVER', 'Unhandled rejection', { reason: String(reason) });
  if (observabilityConfig.OBSERVABILITY_ENABLED) {
    classifyObservabilityError(reason, 'server');
    fireAlert('unhandled_rejection', 'warning', `Unhandled rejection: ${reason}`);
  }
});

export default app;
