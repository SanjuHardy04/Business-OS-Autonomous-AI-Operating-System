import { logger } from '../observability/logger';
import { startSpan, endSpan, addSpanEvent } from '../observability/tracing';
import type { McpTool } from './types';
import { checkToolAllowed } from './permissions';
import { callTool as clientCallTool, getConnectedServers } from './client';
import { getLocalTools, getToolHandler } from './server';
import { CircuitBreaker } from './circuit-breaker';
import { isBlockedToolName, matchesBlockedPattern, validateToolArgs } from './security';
import type { ManifestStore } from '../agents/manifests/manifest-store';
import { ShieldEngine } from '../shields/shield-engine';

export interface BridgeContext {
  agentId?: string;
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  category?: string;
  riskLevel?: string;
  toolVersion?: string;
  manifestMcp?: {
    enabled: boolean;
    allowedServers: string[];
    blockedTools: string[];
  };
}

export interface BridgeResult {
  success: boolean;
  content?: unknown;
  error?: string;
  durationMs: number;
  stageReached: string;
}

interface BridgeStage {
  name: string;
  check(ctx: BridgeContext): { passed: boolean; failReason?: string };
}

const circuitBreakers = new Map<string, CircuitBreaker>();

function getCircuitBreaker(serverId: string): CircuitBreaker {
  let cb = circuitBreakers.get(serverId);
  if (!cb) {
    cb = new CircuitBreaker({ failureThreshold: 5, resetTimeoutMs: 30000 });
    circuitBreakers.set(serverId, cb);
  }
  return cb;
}

const stages: BridgeStage[] = [
  {
    name: 'security_blocklist',
    check(ctx) {
      const nameCheck = isBlockedToolName(ctx.toolName);
      if (nameCheck) return { passed: false, failReason: `Tool name '${ctx.toolName}' is blocked by security policy` };
      const patternCheck = matchesBlockedPattern(ctx.toolName);
      if (patternCheck) return { passed: false, failReason: `Tool '${ctx.toolName}' matches blocked pattern '${patternCheck}'` };
      const traversalCheck = validateToolArgs(ctx.toolArgs);
      if (traversalCheck) return { passed: false, failReason: traversalCheck };
      return { passed: true };
    },
  },
  {
    name: 'agent_manifest',
    check(ctx) {
      if (!ctx.manifestMcp) return { passed: true };
      if (!ctx.manifestMcp.enabled) return { passed: false, failReason: 'MCP is disabled for this agent' };
      if (ctx.manifestMcp.allowedServers.length > 0 && !ctx.manifestMcp.allowedServers.includes(ctx.serverId)) {
        return { passed: false, failReason: `Server '${ctx.serverId}' not in agent manifest allowlist` };
      }
      if (ctx.manifestMcp.blockedTools.includes(ctx.toolName)) {
        return { passed: false, failReason: `Tool '${ctx.toolName}' blocked by agent manifest` };
      }
      return { passed: true };
    },
  },
  {
    name: 'permissions',
    check(ctx) {
      if (!ctx.agentId) return { passed: true };
      const result = checkToolAllowed({
        agentId: ctx.agentId,
        serverId: ctx.serverId,
        toolName: ctx.toolName,
        toolArgs: ctx.toolArgs,
        category: ctx.category,
        riskLevel: ctx.riskLevel,
      });
      if (!result.allowed) return { passed: false, failReason: result.reason };
      return { passed: true };
    },
  },
  {
    name: 'circuit_breaker',
    check(ctx) {
      return { passed: true };
    },
  },
  {
    name: 'dispatch',
    check(ctx) {
      return { passed: true };
    },
  },
];

let manifestStore: ManifestStore | null = null;

export function setManifestStore(store: ManifestStore): void {
  ShieldEngine.getInstance().checkSeal();
  manifestStore = store;
}

function resolveManifestMcp(ctx: BridgeContext): BridgeContext['manifestMcp'] {
  if (ctx.manifestMcp) return ctx.manifestMcp;
  if (ctx.agentId && manifestStore) {
    const manifest = manifestStore.get(ctx.agentId);
    if (manifest) {
      return {
        enabled: manifest.mcp.enabled,
        allowedServers: manifest.mcp.allowedServers,
        blockedTools: manifest.mcp.blockedTools,
      };
    }
  }
  return undefined;
}

export async function execute(ctx: BridgeContext): Promise<BridgeResult> {
  bridgeTotalExecutions++;
  const start = Date.now();
  let stageReached = 'none';
  const resolvedMcp = resolveManifestMcp(ctx);

  const span = startSpan({
    name: `mcp.bridge.${ctx.toolName}`,
    kind: 'CLIENT',
    serviceName: 'aethos-api',
    scope: 'mcp.bridge',
    attributes: {
      'mcp.bridge.server_id': ctx.serverId,
      'mcp.bridge.tool_name': ctx.toolName,
      'mcp.bridge.agent_id': ctx.agentId ?? 'anonymous',
      'mcp.bridge.tool_version': ctx.toolVersion ?? '',
    },
  });

  const enrichedCtx: BridgeContext = resolvedMcp
    ? { ...ctx, manifestMcp: resolvedMcp }
    : ctx;

  for (const stage of stages) {
    stageReached = stage.name;
    const result = stage.check(enrichedCtx);
    if (!result.passed) {
      const durationMs = Date.now() - start;
      bridgeStageRejections++;
      addSpanEvent(span.spanId, 'stage_rejected', {
        'mcp.bridge.stage': stage.name,
        'mcp.bridge.reject_reason': result.failReason ?? '',
        'mcp.bridge.duration_ms': durationMs.toString(),
      });
      endSpan(span.spanId, { status: 'ERROR', statusMessage: result.failReason });
      logger.warn('MCP_BRIDGE', `Stage '${stage.name}' rejected call to '${ctx.toolName}' on '${ctx.serverId}'`, { reason: result.failReason });
      return { success: false, error: result.failReason, durationMs, stageReached };
    }
  }

  try {
    const cb = getCircuitBreaker(ctx.serverId);
    const result = await cb.call(async () => {
      if (ctx.serverId === '_local') {
        const tool = getLocalTools().find(t => t.name === ctx.toolName);
        if (!tool) {
          return { success: false, error: `Local tool '${ctx.toolName}' not found` };
        }
        const handler = getToolHandler(ctx.toolName);
        if (handler) {
          return handler(ctx.toolArgs);
        }
        return { success: true, content: { message: `Tool '${ctx.toolName}' executed locally`, tool: ctx.toolName } };
      }
      return clientCallTool(ctx.serverId, ctx.toolName, ctx.toolArgs);
    });

    const durationMs = Date.now() - start;
    if (result.success === false) {
      addSpanEvent(span.spanId, 'dispatch_failed', {
        'mcp.bridge.error': result.error ?? 'unknown',
        'mcp.bridge.duration_ms': durationMs.toString(),
      });
      endSpan(span.spanId, { status: 'ERROR', statusMessage: result.error });
    } else {
      endSpan(span.spanId, { status: 'OK' });
    }
    return {
      success: result.success ?? true,
      content: result.content,
      error: result.error,
      durationMs,
      stageReached: 'complete',
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const error = err instanceof Error ? err.message : String(err);
    addSpanEvent(span.spanId, 'bridge_exception', {
      'mcp.bridge.error': error,
      'mcp.bridge.duration_ms': durationMs.toString(),
    });
    endSpan(span.spanId, { status: 'ERROR', statusMessage: error });
    logger.error('MCP_BRIDGE', `Bridge execution failed for '${ctx.toolName}' on '${ctx.serverId}'`, { error, durationMs });
    return { success: false, error, durationMs, stageReached };
  }
}

let bridgeStageRejections = 0;
let bridgeTotalExecutions = 0;

export function resetCircuitBreaker(serverId: string): void {
  ShieldEngine.getInstance().checkSeal();
  const cb = circuitBreakers.get(serverId);
  if (cb) cb.reset();
}

export function getBridgeHealth(): Record<string, unknown> {
  const states: Record<string, string> = {};
  for (const [id, cb] of circuitBreakers) {
    states[id] = cb.getState();
  }
  return {
    stages: stages.map(s => s.name),
    circuitBreakers: states,
    connectedServers: getConnectedServers(),
    stageCount: stages.length,
    ...getBridgeObservability(),
  };
}

export function getBridgeObservability(): {
  totalExecutions: number;
  stageRejections: number;
  circuitBreakerCount: number;
} {
  return {
    totalExecutions: bridgeTotalExecutions,
    stageRejections: bridgeStageRejections,
    circuitBreakerCount: circuitBreakers.size,
  };
}

export function resetBridgeObservability(): void {
  ShieldEngine.getInstance().checkSeal();
  bridgeTotalExecutions = 0;
  bridgeStageRejections = 0;
  circuitBreakers.clear();
}
