import { logger } from '../observability/logger';
import {
  Command, CommandSchema, DlqEntry, DlqEntrySchema,
  AppRegistration, AppCommandType,
  generateCommandId, generateDlqId,
  MAX_RETRIES, RETRY_BACKOFF_MS,
} from './types';
import { isCommandTypeSupported } from './translator';
import { getApp, updateApp, recordCommand, updateCommand, addToDlq } from './store';

export interface DispatchResult {
  ok: boolean;
  command?: Command;
  error?: string;
  dlqed?: boolean;
}

export interface DispatchRequest {
  appId: string;
  command: AppCommandType;
  params?: Record<string, unknown>;
  issuedBy: string;
  governancePassed?: boolean;
  policyPassed?: boolean;
}

export async function dispatchCommand(req: DispatchRequest): Promise<DispatchResult> {
  const app = getApp(req.appId);
  if (!app) {
    return { ok: false, error: 'App not found.' };
  }

  if (app.status !== 'active') {
    return { ok: false, error: `App is ${app.status}. Only active apps can receive commands.` };
  }

  if (!isCommandTypeSupported(app, req.command)) {
    return {
      ok: false,
      error: `Command '${req.command}' not in app manifest for ${app.name}.`,
    };
  }

  const command = CommandSchema.parse({
    id: generateCommandId(),
    appId: app.id,
    command: req.command,
    params: req.params ?? {},
    issuedBy: req.issuedBy,
    issuedAt: new Date().toISOString(),
    status: 'pending',
    retryCount: 0,
    lastError: null,
    governancePassed: req.governancePassed ?? true,
    policyPassed: req.policyPassed ?? true,
  });

  const saved = await recordCommand(command);
  if (!saved) {
    return { ok: false, error: 'Failed to persist command.' };
  }

  const sent = await sendToApp(app, command);
  if (sent) {
    return { ok: true, command };
  }

  const updated = await updateCommand(command.id, { status: 'failed', lastError: 'HTTP delivery failed' });
  if (!updated) {
    return { ok: false, error: 'Command created but delivery failed and could not update status.' };
  }

  if (command.retryCount >= MAX_RETRIES - 1) {
    const dlqEntry = DlqEntrySchema.parse({
      id: generateDlqId(),
      command: updated,
      failedAt: new Date().toISOString(),
      failedAfterRetries: command.retryCount + 1,
      lastError: 'Max retries reached',
      resolved: false,
      resolvedAt: null,
    });
    await addToDlq(dlqEntry);
    logger.warn('CONTRACT', `Command ${command.id} moved to DLQ after ${command.retryCount + 1} retries`);
    return { ok: false, command: updated, error: 'Delivery failed. Command moved to DLQ.', dlqed: true };
  }

  const incremented = await updateCommand(command.id, { retryCount: command.retryCount + 1 });
  if (incremented) {
    setTimeout(() => retryDispatch(incremented), RETRY_BACKOFF_MS);
  }

  return { ok: false, command: updated, error: 'Delivery failed. Retry scheduled.' };
}

async function sendToApp(app: AppRegistration, command: Command): Promise<boolean> {
  try {
    const response = await fetch(app.appUrl.replace(/\/$/, '') + '/__aethos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-AethOS-Command': command.command,
        'X-AethOS-Signature': command.id,
      },
      body: JSON.stringify({
        command: command.command,
        id: command.id,
        params: command.params,
        issuedAt: command.issuedAt,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (response.ok) {
      await updateCommand(command.id, { status: 'acknowledged' });
      logger.info('CONTRACT', `Command ${command.id} acknowledged by ${app.name}`);
      return true;
    }

    const body = await response.text().catch(() => '');
    logger.warn('CONTRACT', `Command ${command.id} rejected by ${app.name}: ${response.status} ${body.slice(0, 200)}`);
    return false;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    logger.error('CONTRACT', `Command ${command.id} delivery failed for ${app.name}: ${msg}`);
    return false;
  }
}

async function retryDispatch(command: Command): Promise<void> {
  const app = getApp(command.appId);
  if (!app || app.status !== 'active') {
    await updateCommand(command.id, { status: 'failed', lastError: 'App inactive during retry' });
    return;
  }

  const sent = await sendToApp(app, command);
  if (sent) return;

  const updated = await updateCommand(command.id, {
    status: 'failed',
    lastError: 'Retry delivery failed',
    retryCount: command.retryCount + 1,
  });

  if (updated && updated.retryCount >= MAX_RETRIES) {
    const dlqEntry = DlqEntrySchema.parse({
      id: generateDlqId(),
      command: updated,
      failedAt: new Date().toISOString(),
      failedAfterRetries: updated.retryCount,
      lastError: 'Max retries reached after retry',
      resolved: false,
      resolvedAt: null,
    });
    await addToDlq(dlqEntry);
    logger.warn('CONTRACT', `Command ${command.id} moved to DLQ after retry exhaustion`);
  }
}

export async function retryAllFailedCommands(appId?: string): Promise<number> {
  const { getCommands } = await import('./store');
  const allCommands = getCommands(appId);
  const failed = allCommands.filter(c => c.status === 'failed' && c.retryCount < MAX_RETRIES);
  let retried = 0;
  for (const cmd of failed) {
    const app = getApp(cmd.appId);
    if (app && app.status === 'active') {
      const sent = await sendToApp(app, cmd);
      if (sent) retried++;
    }
  }
  return retried;
}
