import { logger } from './logger';
import { z } from 'zod';

const OTEL_DEFAULT_URL = 'http://localhost:4318/v1/traces';

export const OBSERVABILITY_CONFIG_DEFAULTS = {
  LOG_DIR_DEFAULT: undefined as string | undefined,
  LOG_LEVEL_DEFAULT: 'info' as string,
  LOG_RETENTION_DAYS: 30,
  LOG_MAX_SIZE_MB: 500,
  LOG_ROTATE_SIZE_MB: 100,
  ALERT_CRITICAL_EMAIL: true,
  ALERT_WEBHOOK_URL: undefined as string | undefined,
  ALERT_DEDUP_WINDOW_MIN: 60,
  HEALTH_CHECK_TIMEOUT_MS: 2000,
  METRICS_PROMETHEUS: false,
  METRICS_PROMETHEUS_PORT: 9464,
  METRICS_ENABLE_AGENT_METRICS: true,
  METRICS_ENABLE_OPENINFERENCE: true,
  METRICS_ENABLE_RESOURCE_MONITOR: true,
  METRICS_RESOURCE_INTERVAL_MS: 10000,
  METRICS_ENABLE_ALERT_RULES: true,
  ALERT_RULES_EVAL_INTERVAL_MS: 30000,
  OTEL_METRICS_ENABLED: true,
  OTEL_METRICS_EXPORT_INTERVAL_MS: 30000,
  LOG_INJECT_TRACE_ID: true,
  SMTP_HOST: undefined as string | undefined,
  SMTP_PORT: 587,
  SMTP_USER: undefined as string | undefined,
  SMTP_PASS: undefined as string | undefined,
  OBSERVABILITY_ENABLED: true,
  OTEL_ENABLED: true,
  OTEL_EXPORTER_OTLP_ENDPOINT: OTEL_DEFAULT_URL,
  OTEL_SERVICE_NAME: 'aethos-api',
  OTEL_SAMPLE_RATE: 1,
};

export const ObservabilityConfigSchema = z.object({
  LOG_DIR: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_RETENTION_DAYS: z.number().int().min(1).max(365).default(30),
  LOG_MAX_SIZE_MB: z.number().int().min(10).max(10000).default(500),
  LOG_ROTATE_SIZE_MB: z.number().int().min(10).max(1000).default(100),
  ALERT_CRITICAL_EMAIL: z.boolean().default(true),
  ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),
  ALERT_DEDUP_WINDOW_MIN: z.number().int().min(1).max(1440).default(60),
  HEALTH_CHECK_TIMEOUT_MS: z.number().int().min(100).max(30000).default(2000),
  METRICS_PROMETHEUS: z.boolean().default(false),
  METRICS_PROMETHEUS_PORT: z.number().int().min(1024).max(65535).default(9464),
  METRICS_ENABLE_AGENT_METRICS: z.boolean().default(true),
  METRICS_ENABLE_OPENINFERENCE: z.boolean().default(true),
  METRICS_ENABLE_RESOURCE_MONITOR: z.boolean().default(true),
  METRICS_RESOURCE_INTERVAL_MS: z.number().int().min(1000).max(60000).default(10000),
  METRICS_ENABLE_ALERT_RULES: z.boolean().default(true),
  ALERT_RULES_EVAL_INTERVAL_MS: z.number().int().min(5000).max(300000).default(30000),
  OTEL_METRICS_ENABLED: z.boolean().default(true),
  OTEL_METRICS_EXPORT_INTERVAL_MS: z.number().int().min(5000).max(300000).default(30000),
  LOG_INJECT_TRACE_ID: z.boolean().default(true),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.number().int().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  OBSERVABILITY_ENABLED: z.boolean().default(true),
  OTEL_ENABLED: z.boolean().default(true),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().default(OTEL_DEFAULT_URL),
  OTEL_SERVICE_NAME: z.string().default('aethos-api'),
  OTEL_SAMPLE_RATE: z.number().min(0).max(1).default(1),
});

export type ObservabilityConfig = z.infer<typeof ObservabilityConfigSchema>;

function emptyToUndefined(val: unknown): unknown {
  if (typeof val === 'string' && val.trim() === '') return undefined;
  return val;
}

const envOverrideSchema = z.object({
  LOG_DIR: z.preprocess(emptyToUndefined, z.string().optional()),
  LOG_LEVEL: z.preprocess(emptyToUndefined, z.enum(['debug', 'info', 'warn', 'error']).optional()),
  OBSERVABILITY_ENABLED: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
  SMTP_HOST: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().optional()),
  SMTP_USER: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_PASS: z.preprocess(emptyToUndefined, z.string().optional()),
  ALERT_WEBHOOK_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  OTEL_ENABLED: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).optional()),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(emptyToUndefined, z.string().optional()),
  OTEL_SERVICE_NAME: z.preprocess(emptyToUndefined, z.string().optional()),
  OTEL_SAMPLE_RATE: z.preprocess(emptyToUndefined, z.coerce.number().optional()),
});

function loadConfig(): ObservabilityConfig {
  const envOverrides = envOverrideSchema.safeParse(process.env);
  const overrides = envOverrides.success ? envOverrides.data : {};

  const config: ObservabilityConfig = {
    LOG_DIR: overrides.LOG_DIR || OBSERVABILITY_CONFIG_DEFAULTS.LOG_DIR_DEFAULT,
    LOG_LEVEL: (overrides.LOG_LEVEL as ObservabilityConfig['LOG_LEVEL']) || 'info',
    LOG_RETENTION_DAYS: OBSERVABILITY_CONFIG_DEFAULTS.LOG_RETENTION_DAYS,
    LOG_MAX_SIZE_MB: OBSERVABILITY_CONFIG_DEFAULTS.LOG_MAX_SIZE_MB,
    LOG_ROTATE_SIZE_MB: OBSERVABILITY_CONFIG_DEFAULTS.LOG_ROTATE_SIZE_MB,
    ALERT_CRITICAL_EMAIL: OBSERVABILITY_CONFIG_DEFAULTS.ALERT_CRITICAL_EMAIL,
    ALERT_WEBHOOK_URL: overrides.ALERT_WEBHOOK_URL || OBSERVABILITY_CONFIG_DEFAULTS.ALERT_WEBHOOK_URL,
    ALERT_DEDUP_WINDOW_MIN: OBSERVABILITY_CONFIG_DEFAULTS.ALERT_DEDUP_WINDOW_MIN,
    HEALTH_CHECK_TIMEOUT_MS: OBSERVABILITY_CONFIG_DEFAULTS.HEALTH_CHECK_TIMEOUT_MS,
    METRICS_PROMETHEUS: OBSERVABILITY_CONFIG_DEFAULTS.METRICS_PROMETHEUS,
    METRICS_PROMETHEUS_PORT: Number(process.env.METRICS_PROMETHEUS_PORT) || OBSERVABILITY_CONFIG_DEFAULTS.METRICS_PROMETHEUS_PORT,
    METRICS_ENABLE_AGENT_METRICS: process.env.METRICS_ENABLE_AGENT_METRICS !== 'false',
    METRICS_ENABLE_OPENINFERENCE: process.env.METRICS_ENABLE_OPENINFERENCE !== 'false',
    METRICS_ENABLE_RESOURCE_MONITOR: process.env.METRICS_ENABLE_RESOURCE_MONITOR !== 'false',
    METRICS_RESOURCE_INTERVAL_MS: Number(process.env.METRICS_RESOURCE_INTERVAL_MS) || OBSERVABILITY_CONFIG_DEFAULTS.METRICS_RESOURCE_INTERVAL_MS,
    METRICS_ENABLE_ALERT_RULES: process.env.METRICS_ENABLE_ALERT_RULES !== 'false',
    ALERT_RULES_EVAL_INTERVAL_MS: Number(process.env.ALERT_RULES_EVAL_INTERVAL_MS) || OBSERVABILITY_CONFIG_DEFAULTS.ALERT_RULES_EVAL_INTERVAL_MS,
    OTEL_METRICS_ENABLED: process.env.OTEL_METRICS_ENABLED !== 'false',
    OTEL_METRICS_EXPORT_INTERVAL_MS: Number(process.env.OTEL_METRICS_EXPORT_INTERVAL_MS) || OBSERVABILITY_CONFIG_DEFAULTS.OTEL_METRICS_EXPORT_INTERVAL_MS,
    LOG_INJECT_TRACE_ID: process.env.LOG_INJECT_TRACE_ID !== 'false',
    SMTP_HOST: overrides.SMTP_HOST || OBSERVABILITY_CONFIG_DEFAULTS.SMTP_HOST,
    SMTP_PORT: overrides.SMTP_PORT || OBSERVABILITY_CONFIG_DEFAULTS.SMTP_PORT,
    SMTP_USER: overrides.SMTP_USER || OBSERVABILITY_CONFIG_DEFAULTS.SMTP_USER,
    SMTP_PASS: overrides.SMTP_PASS || OBSERVABILITY_CONFIG_DEFAULTS.SMTP_PASS,
    OBSERVABILITY_ENABLED: overrides.OBSERVABILITY_ENABLED !== 'false',
    OTEL_ENABLED: overrides.OTEL_ENABLED !== 'false',
    OTEL_EXPORTER_OTLP_ENDPOINT: overrides.OTEL_EXPORTER_OTLP_ENDPOINT || OBSERVABILITY_CONFIG_DEFAULTS.OTEL_EXPORTER_OTLP_ENDPOINT,
    OTEL_SERVICE_NAME: overrides.OTEL_SERVICE_NAME || OBSERVABILITY_CONFIG_DEFAULTS.OTEL_SERVICE_NAME,
    OTEL_SAMPLE_RATE: overrides.OTEL_SAMPLE_RATE ?? OBSERVABILITY_CONFIG_DEFAULTS.OTEL_SAMPLE_RATE,
  };

  const result = ObservabilityConfigSchema.safeParse(config);
  if (!result.success) {
    logger.warn('observability', 'Config validation issues');
    for (const issue of result.error.issues) {
      logger.warn('observability', `Config issue: ${issue.path.join('.')}: ${issue.message}`);
    }
    return ObservabilityConfigSchema.parse(OBSERVABILITY_CONFIG_DEFAULTS);
  }

  return result.data;
}

export const observabilityConfig = loadConfig();
