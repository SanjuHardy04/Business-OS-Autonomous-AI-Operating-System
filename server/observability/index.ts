import { registerLogHook, logger, clearLogHooks } from './logger';
import { LogAggregator } from './log-aggregator';
import { LogSchemaRegistry, shouldValidateSchema } from './log-schema';

export interface CentralLoggingConfig {
  aggregate?: boolean;
  schemaRegistry?: boolean;
  validateSchema?: boolean;
}

const defaultConfig: CentralLoggingConfig = {
  aggregate: true,
  schemaRegistry: true,
  validateSchema: shouldValidateSchema(),
};

let initialized = false;
let globalAggregator: LogAggregator | null = null;
let globalSchemaRegistry: LogSchemaRegistry | null = null;

export function getGlobalAggregator(): LogAggregator | null {
  return globalAggregator;
}

export function getGlobalSchemaRegistry(): LogSchemaRegistry | null {
  return globalSchemaRegistry;
}

export function initCentralLogging(config?: CentralLoggingConfig): void {
  if (initialized) return;
  const cfg = { ...defaultConfig, ...config };
  clearLogHooks();

  if (cfg.schemaRegistry) {
    globalSchemaRegistry = new LogSchemaRegistry();
    globalSchemaRegistry.loadFromDisk();
  }

  if (cfg.aggregate) {
    globalAggregator = new LogAggregator();
    registerLogHook((entry) => {
      if (cfg.validateSchema && globalSchemaRegistry) {
        const result = globalSchemaRegistry.validate(entry.m, entry.d);
        if (!result.valid) {
          logger.warn('SCHEMA', `Log schema validation failed for module '${entry.m}'`, {
            errors: result.errors,
            module: entry.m,
          });
        }
      }
      globalAggregator!.recordEntry(entry);
    });
  }

  initialized = true;
}

export function shutdownCentralLogging(): void {
  if (globalSchemaRegistry) {
    globalSchemaRegistry.saveToDisk();
  }
  clearLogHooks();
  globalAggregator = null;
  globalSchemaRegistry = null;
  initialized = false;
}

export { searchIndex } from './log-index';
export type { SearchOptions, SearchResult } from './log-index';
export { LogAggregator } from './log-aggregator';
export { LogSchemaRegistry, shouldValidateSchema } from './log-schema';
export { filterEntry, matchesSample, LogStreamBuffer } from './log-stream';
export type { StreamFilter, StreamOptions } from './log-stream';

// #101 Observability Stack — new subsystem exports
export { startPrometheusServer, stopPrometheusServer, getPrometheusStatus, getCombinedMetrics } from './prometheus';
export { initOtelMetrics, startOtelMetricsExport, stopOtelMetrics, getOtelMetricsStatus, forceExport } from './otel-metrics';
export { startResourceMonitor, stopResourceMonitor, getResourceMonitorRunning, collectResourceSample, getResourceMetrics } from './resources';
export { getExemplars, getExemplarStats, recordExemplar, formatExemplarForPrometheus, resetExemplars } from './exemplars';
export type { ExemplarData } from './exemplars';
export { createAlertRule, updateAlertRule, deleteAlertRule, getAlertRule, getAlertRules, evaluateAlertRules, startAlertRuleEngine, stopAlertRuleEngine, isAlertRuleEngineRunning, resetAlertRules } from './alert-rules';
export type { AlertRule, AlertRuleInput, AlertRuleEvalResult } from './alert-rules';
