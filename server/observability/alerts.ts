import { observabilityConfig } from './config';
import { logger } from './logger';
import type { ErrorSeverity } from './error-classifier';

export interface AlertEvent {
  id: string;
  type: string;
  severity: ErrorSeverity;
  message: string;
  data: Record<string, unknown>;
  traceId?: string;
  timestamp: string;
  source?: string;
  acknowledged: boolean;
}

let alertHistory: AlertEvent[] = [];
let recentAlertTypes = new Map<string, number>();
const MAX_ALERT_HISTORY = 1000;

let alertIdCounter = 0;

export function resetAlerts(): void {
  alertHistory = [];
  recentAlertTypes = new Map();
  alertIdCounter = 0;
}

function generateAlertId(): string {
  alertIdCounter++;
  return `alert_${Date.now()}_${alertIdCounter}`;
}

function isDuplicate(type: string): boolean {
  const now = Date.now();
  const windowMs = observabilityConfig.ALERT_DEDUP_WINDOW_MIN * 60 * 1000;
  const lastFired = recentAlertTypes.get(type);
  if (lastFired && (now - lastFired) < windowMs) {
    return true;
  }
  recentAlertTypes.set(type, now);
  if (recentAlertTypes.size > 100) {
    const oldest = [...recentAlertTypes.entries()].sort((a, b) => a[1] - b[1])[0];
    if (oldest) recentAlertTypes.delete(oldest[0]);
  }
  return false;
}

export function fireAlert(type: string, severity: ErrorSeverity, message: string, data?: Record<string, unknown>, traceId?: string): AlertEvent {
  const alert: AlertEvent = {
    id: generateAlertId(),
    type,
    severity,
    message,
    data: data || {},
    traceId,
    timestamp: new Date().toISOString(),
    acknowledged: false,
  };

  alertHistory.unshift(alert);
  if (alertHistory.length > MAX_ALERT_HISTORY) {
    alertHistory.length = MAX_ALERT_HISTORY;
  }

  const deduped = isDuplicate(type);
  if (deduped && severity === 'info') {
    return alert;
  }

  const logFn = severity === 'critical' ? 'error' : severity === 'warning' ? 'warn' : 'info';
  if (logger && typeof logger[logFn] === 'function') {
    logger[logFn](
      'alerts',
      deduped ? `${message} (deduped)` : message,
      { alertId: alert.id, severity, type, deduped, ...data },
      traceId,
    );
  }

  if (severity === 'critical' && !deduped) {
    deliverCriticalAlert(alert).catch(err => {
      if (logger && typeof logger.error === 'function') {
        logger.error('alerts', 'Critical alert delivery failed', { alertId: alert.id, error: err instanceof Error ? err.message : 'Unknown' });
      }
    });
  }

  return alert;
}

async function deliverCriticalAlert(alert: AlertEvent): Promise<void> {
  const errors: string[] = [];

  if (observabilityConfig.ALERT_CRITICAL_EMAIL && observabilityConfig.SMTP_HOST) {
    try {
      await sendEmailAlert(alert);
    } catch (e: any) {
      errors.push(`email: ${e.message}`);
      if (logger && typeof logger.error === 'function') {
        logger.error('alerts', 'Email delivery failed', { alertId: alert.id, error: e.message }, alert.traceId);
      }
    }
  }

  if (observabilityConfig.ALERT_WEBHOOK_URL) {
    try {
      await sendWebhookAlert(alert);
    } catch (e: any) {
      errors.push(`webhook: ${(e as Error).message}`);
      if (logger && typeof logger.error === 'function') {
        logger.error('alerts', 'Webhook delivery failed', { alertId: alert.id, error: (e as Error).message }, alert.traceId);
      }
    }
  }

  if (errors.length > 0) {
    if (logger && typeof logger.warn === 'function') {
      logger.warn('alerts', `Alert ${alert.id} delivery partial failure`, { errors, alertId: alert.id }, alert.traceId);
    }
  }
}

async function sendEmailAlert(alert: AlertEvent): Promise<void> {
  if (!observabilityConfig.SMTP_HOST) return;

  let nodemailer: any;
  try {
    // @ts-ignore - nodemailer may not be installed; handled by try-catch
    nodemailer = await import('nodemailer');
  } catch {
    throw new Error('nodemailer not installed');
  }

  const { createTransport } = nodemailer;
  const transporter = createTransport({
    host: observabilityConfig.SMTP_HOST,
    port: observabilityConfig.SMTP_PORT,
    ...(observabilityConfig.SMTP_USER ? {
      auth: {
        user: observabilityConfig.SMTP_USER,
        pass: observabilityConfig.SMTP_PASS,
      },
    } : {}),
  });

  await transporter.sendMail({
    to: 'founder@businessos.local',
    subject: `[CRITICAL] ${alert.type}: ${alert.message.slice(0, 100)}`,
    text: [
      `Alert: ${alert.id}`,
      `Type: ${alert.type}`,
      `Severity: ${alert.severity}`,
      `Message: ${alert.message}`,
      `Trace: ${alert.traceId || 'N/A'}`,
      `Time: ${alert.timestamp}`,
      `Data: ${JSON.stringify(alert.data, null, 2)}`,
    ].join('\n'),
  });
}

async function sendWebhookAlert(alert: AlertEvent): Promise<void> {
  const url = observabilityConfig.ALERT_WEBHOOK_URL;
  if (!url) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);
  const response = await fetch(url, {
    method: 'POST',
    signal: controller.signal,
    headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'alert',
        id: alert.id,
        type: alert.type,
        severity: alert.severity,
        message: alert.message,
        traceId: alert.traceId,
        timestamp: alert.timestamp,
        source: alert.source,
        data: alert.data,
      }),
    });
    clearTimeout(timeoutId);

  if (!response.ok) {
    throw new Error(`Webhook returned ${response.status}`);
  }
}

export function acknowledgeAlert(alertId: string): boolean {
  const alert = alertHistory.find(a => a.id === alertId);
  if (!alert) return false;
  alert.acknowledged = true;
  return true;
}

export function getActiveAlerts(severity?: ErrorSeverity): AlertEvent[] {
  let alerts = alertHistory.filter(a => !a.acknowledged);
  if (severity) {
    alerts = alerts.filter(a => a.severity === severity);
  }
  return alerts;
}

export function getAlertHistory(limit = 100, severity?: ErrorSeverity): AlertEvent[] {
  let alerts = [...alertHistory];
  if (severity) {
    alerts = alerts.filter(a => a.severity === severity);
  }
  return alerts.slice(0, limit);
}

export function getAlertStats(): { total: number; active: number; critical: number; warning: number; info: number } {
  const active = alertHistory.filter(a => !a.acknowledged);
  return {
    total: alertHistory.length,
    active: active.length,
    critical: active.filter(a => a.severity === 'critical').length,
    warning: active.filter(a => a.severity === 'warning').length,
    info: active.filter(a => a.severity === 'info').length,
  };
}
