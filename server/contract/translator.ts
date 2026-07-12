import {
  AppRegistration, InboundEvent, UniversalEvent, UniversalEventSchema,
  APP_COMMAND_TYPES, AppCommandType,
  generateEventId,
} from './types';

const BYTE_ESTIMATE_FACTOR = 2;

function estimatePayloadSize(payload: Record<string, unknown>): number {
  return Math.ceil(JSON.stringify(payload).length * BYTE_ESTIMATE_FACTOR);
}

export interface TranslationResult {
  event: UniversalEvent;
  originalType: string;
  eventSize: number;
}

export function translateEvent(inbound: InboundEvent, app: AppRegistration): TranslationResult {
  const originalType = inbound.event;
  const { apiKey: _apiKey, event: _event, ...rest } = inbound as any;
  const payload = rest.payload ?? {};

  const timestamp = new Date().toISOString();
  const type =
    originalType === 'payment.succeeded' ? 'payment.succeeded' :
    originalType === 'payment.failed' ? 'payment.failed' :
    originalType === 'payment.refunded' ? 'payment.refunded' :
    originalType === 'user.signed_up' ? 'user.signed_up' :
    originalType === 'user.cancelled' ? 'user.cancelled' :
    originalType === 'user.upgraded' ? 'user.upgraded' :
    originalType === 'user.downgraded' ? 'user.downgraded' :
    originalType === 'subscription.created' ? 'subscription.created' :
    originalType === 'subscription.cancelled' ? 'subscription.cancelled' :
    originalType === 'subscription.updated' ? 'subscription.updated' :
    originalType === 'thread.created' ? 'thread.created' :
    originalType === 'thread.deleted' ? 'thread.deleted' :
    originalType === 'app.health_check' ? 'app.health_check' :
    originalType === 'app.error' ? 'app.error' :
    'app.error';

  const translated = type !== 'app.error';
  const estimatedSize = estimatePayloadSize(payload);

  const event: UniversalEvent = UniversalEventSchema.parse({
    id: generateEventId(),
    appId: app.id,
    appName: app.name,
    timestamp,
    type,
    payload,
    originalType,
    size: estimatedSize,
    translated,
  });

  return { event, originalType, eventSize: estimatedSize };
}

export function isEventTypeSubscribed(app: AppRegistration, eventType: string): boolean {
  return app.manifest.events.includes(eventType as any);
}

export function isCommandTypeSupported(app: AppRegistration, commandType: string): boolean {
  return app.manifest.commands.includes(commandType as any);
}

export function formatPayloadForLog(payload: Record<string, unknown>): string {
  try {
    const str = JSON.stringify(payload);
    return str.length > 500 ? str.slice(0, 500) + '...' : str;
  } catch {
    return '[unserializable]';
  }
}
