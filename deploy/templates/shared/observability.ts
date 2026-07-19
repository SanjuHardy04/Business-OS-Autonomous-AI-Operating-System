import type { AgentArchetype, ObservabilityConfig } from './types';
import { ARCHETYPE_DEFAULTS } from './base-config';

const OTEL_ENDPOINT = 'http://localhost:4318/v1/traces';

export const OBSERVABILITY_DEFAULTS: Record<AgentArchetype, ObservabilityConfig> = {
  analyst: {
    tracing: true,
    otlpEndpoint: OTEL_ENDPOINT,
    serviceName: 'aethos-analyst-agent',
    sampleRate: 0.5,
    langSmithProject: 'aethos-analyst',
    metrics: true,
    logging: 'info',
  },
  writer: {
    tracing: true,
    otlpEndpoint: OTEL_ENDPOINT,
    serviceName: 'aethos-writer-agent',
    sampleRate: 0.5,
    langSmithProject: 'aethos-writer',
    metrics: true,
    logging: 'info',
  },
  coder: {
    tracing: true,
    otlpEndpoint: OTEL_ENDPOINT,
    serviceName: 'aethos-coder-agent',
    sampleRate: 0.5,
    langSmithProject: 'aethos-coder',
    metrics: true,
    logging: 'debug',
  },
  support: {
    tracing: true,
    otlpEndpoint: OTEL_ENDPOINT,
    serviceName: 'aethos-support-agent',
    sampleRate: 0.1,
    langSmithProject: 'aethos-support',
    metrics: true,
    logging: 'warn',
  },
};

export function getObservabilityConfig(archetype: AgentArchetype): ObservabilityConfig {
  return { ...OBSERVABILITY_DEFAULTS[archetype] };
}

export function generateOtelEnvVars(archetype: AgentArchetype): Record<string, string> {
  const config = getObservabilityConfig(archetype);
  return {
    OTEL_SERVICE_NAME: config.serviceName,
    OTEL_EXPORTER_OTLP_ENDPOINT: config.otlpEndpoint,
    OTEL_TRACES_SAMPLER: config.sampleRate < 1 ? 'traceidratio' : 'always_on',
    OTEL_TRACES_SAMPLER_ARG: String(config.sampleRate),
    OTEL_METRICS_ENABLED: config.metrics ? 'true' : 'false',
    OTEL_LOG_LEVEL: config.logging.toUpperCase(),
    LANGCHAIN_PROJECT: config.langSmithProject ?? '',
  };
}

export function buildOtelInitSnippet(archetype: AgentArchetype): string {
  const config = getObservabilityConfig(archetype);
  return [
    `// OpenTelemetry initialization for ${archetype}-agent`,
    `import { initOtel } from '@/server/observability/otel';`,
    '',
    `initOtel({`,
    `  serviceName: '${config.serviceName}',`,
    `  endpoint: '${config.otlpEndpoint}',`,
    `  sampleRate: ${config.sampleRate},`,
    `  enabled: ${config.tracing},`,
    `});`,
  ].join('\n');
}

export function langSmithProjectEnv(archetype: AgentArchetype): string {
  const config = getObservabilityConfig(archetype);
  return config.langSmithProject ? `LANGCHAIN_PROJECT=${config.langSmithProject}` : '';
}

export function getLowestBudgetArchetype(): AgentArchetype {
  let min = Infinity;
  let result: AgentArchetype = 'analyst';
  for (const [key, def] of Object.entries(ARCHETYPE_DEFAULTS)) {
    if (def.budget < min) {
      min = def.budget;
      result = key as AgentArchetype;
    }
  }
  return result;
}
