import * as fs from 'fs';
import * as path from 'path';
import {
  PromptLayer,
  AssembledPrompt,
  BASE_DIR,
  DEPT_DIR,
  ACTION_DIR,
  SAFETY_DIR,
  EXAMPLE_DIR,
} from './types';
import { PromptStore, promptStore } from './store';
import { PromptResolver, promptResolver } from './resolver';
import { PromptCache, promptCache } from './cache';
import { PromptMigration, promptMigration } from './migration';

interface AssemblyContext {
  agentId: string;
  agentName: string;
  agentRole: string;
  agentDepartment: string;
  agentTier: number;
  agentModel: string;
  agentAutonomy: string;
  actionType?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  userTier?: string;
  conversationId?: string;
  messageCount?: number;
  actionPayload?: Record<string, unknown>;
}

export class PromptAssemblyEngine {
  private store: PromptStore;
  private resolver: PromptResolver;
  private cache: PromptCache;
  private migration: PromptMigration;

  constructor(
    store: PromptStore = promptStore,
    resolver: PromptResolver = promptResolver,
    cache: PromptCache = promptCache,
    migration: PromptMigration = promptMigration,
  ) {
    this.store = store;
    this.resolver = resolver;
    this.cache = cache;
    this.migration = migration;
  }

  assemble(context: AssemblyContext): AssembledPrompt {
    const config = this.store.getConfig();
    if (!config.enabled) {
      return this.buildDegraded(context, 'Assembly engine disabled by config');
    }

    const cacheKey = this.buildCacheKey(context);
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const baseContent = this.readPromptFile('base', config.defaultBaseVersion);
    const deptContent = this.readPromptFile('dept', context.agentDepartment, context.agentId);
    const actionContent = context.actionType
      ? this.readPromptFile('action', undefined, context.actionType)
      : '';
    const safetyContent = this.readPromptFile('safety', config.defaultSafetyVersion);
    const exampleContent = this.readExample(context);

    if (!baseContent) {
      if (config.degradedFallback) {
        return this.buildDegraded(context, 'Base prompt missing, using degraded fallback');
      }
      throw new Error(`Base prompt version ${config.defaultBaseVersion} not found`);
    }

    const resolveCtx = this.buildResolveContext(context);

    const baseResolved = this.resolver.resolveVars(baseContent, resolveCtx);
    const deptResolved = deptContent ? this.resolver.resolveVars(deptContent, resolveCtx) : { resolved: '', unresolved: [] };
    const actionResolved = actionContent ? this.resolver.resolveVars(actionContent, resolveCtx) : { resolved: '', unresolved: [] };
    const safetyResolved = safetyContent ? this.resolver.resolveVars(safetyContent, resolveCtx) : { resolved: '', unresolved: [] };
    const exampleResolved = exampleContent ? this.resolver.resolveVars(exampleContent, resolveCtx) : { resolved: '', unresolved: [] };

    const tokenBudget = this.resolver.computeBudget(
      this.resolver.estimateTokens(baseResolved.resolved),
      this.resolver.estimateTokens(deptResolved.resolved),
      this.resolver.estimateTokens(actionResolved.resolved),
      this.resolver.estimateTokens(safetyResolved.resolved),
      this.resolver.estimateTokens(exampleResolved.resolved),
      config.maxAssemblyTokens,
      config.hardTokenCeiling,
      config.truncationPriority,
    );

    let assembled = '';
    assembled += baseResolved.resolved + '\n\n';

    if (!tokenBudget.truncatedLayers.includes('dept')) {
      assembled += deptResolved.resolved + '\n\n';
    }
    if (!tokenBudget.truncatedLayers.includes('action')) {
      assembled += actionResolved.resolved + '\n\n';
    }
    if (!tokenBudget.truncatedLayers.includes('safety')) {
      assembled += safetyResolved.resolved + '\n\n';
    }
    if (!tokenBudget.truncatedLayers.includes('example')) {
      assembled += exampleResolved.resolved + '\n\n';
    }

    const allUnresolved = [
      ...baseResolved.unresolved,
      ...deptResolved.unresolved,
      ...actionResolved.unresolved,
      ...safetyResolved.unresolved,
      ...exampleResolved.unresolved,
    ];

    if (allUnresolved.length > 0) {
      assembled += `<!-- WARN: unresolved vars: ${allUnresolved.join(', ')} -->\n`;
    }

    const assembledPrompt: AssembledPrompt = {
      id: cacheKey,
      agentId: context.agentId,
      actionType: context.actionType,
      content: assembled.trim(),
      totalTokens: tokenBudget.totalTokens,
      layersUsed: ['base', 'dept', ...(context.actionType ? ['action' as const] : []), ...(safetyContent ? ['safety' as const] : []), ...(exampleContent ? ['example' as const] : [])],
      versions: {
        base: config.defaultBaseVersion,
        dept: this.getDeptFileVersion(context),
        action: context.actionType || 'none',
        safety: config.defaultSafetyVersion,
        example: 'v1',
      },
      assembledAt: new Date().toISOString(),
      cacheKey,
      degraded: false,
    };

    this.cache.set(cacheKey, assembledPrompt);
    this.store.cacheAssembly(assembledPrompt);

    return assembledPrompt;
  }

  private readPromptFile(layer: string, version?: string, subId?: string): string | null {
    let filePath: string;
    if (layer === 'base') {
      filePath = path.join(BASE_DIR, `${version || 'v3'}.prompt`);
    } else if (layer === 'safety') {
      filePath = path.join(SAFETY_DIR, `${version || 'v1'}.prompt`);
    } else if (layer === 'dept' && subId) {
      const deptDir = this.resolveDeptDir(subId);
      if (!deptDir) return null;
      filePath = path.join(deptDir, `${subId}.prompt`);
    } else if (layer === 'action' && subId) {
      filePath = path.join(ACTION_DIR, `${subId}.prompt`);
    } else {
      return null;
    }

    try {
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  private readExample(context: AssemblyContext): string | null {
    const pattern = context.actionType
      ? `${context.actionType}-after.md`
      : null;
    if (!pattern) return null;

    const filePath = path.join(EXAMPLE_DIR, pattern);
    try {
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  private resolveDeptDir(agentId: string): string | null {
    const departments: Record<string, string> = {
      'master-orchestrator': 'exec-ops', 'growth-architect': 'exec-ops',
      'execops-head-ai': 'exec-ops', 'ceo-ai': 'exec-ops', 'cfo-ai': 'exec-ops',
      'cto-ai': 'exec-ops', 'finops-ai': 'exec-ops', 'vendor-ai': 'exec-ops',
      'secrisk-head-ai': 'sec-risk', 'security-ai': 'sec-risk', 'risk-ai': 'sec-risk',
      'compliance-ai': 'sec-risk', 'incident-ai': 'sec-risk', 'legal-ai': 'sec-risk',
      'eng-head-ai': 'engineering', 'engineering-ai': 'engineering', 'infra-ai': 'engineering',
      'voice-ai': 'engineering', 'qa-ai': 'engineering', 'modeleval-ai': 'engineering',
      'product-ai': 'engineering', 'data-ai': 'engineering',
      'mktg-head-ai': 'marketing', 'marketing-ai': 'marketing', 'content-ai': 'marketing',
      'social-media-ai': 'marketing', 'growth-ai': 'marketing', 'analytics-ai': 'marketing',
      'creative-ai': 'marketing', 'reputation-ai': 'marketing', 'psyche-marketing-ai': 'marketing',
      'ai-influencer-creator': 'marketing',
      'sales-head-ai': 'sales', 'sales-ai': 'sales', 'customer-support-ai': 'sales',
      'research-ai': 'sales', 'comp-intel-ai': 'sales', 'knowledge-ai': 'sales',
    };

    const dept = departments[agentId];
    return dept ? path.join(DEPT_DIR, dept) : null;
  }

  private getDeptFileVersion(context: AssemblyContext): string {
    return context.actionType ? 'v1' : 'v1';
  }

  private buildCacheKey(context: AssemblyContext): string {
    const now = new Date();
    const parts = [
      context.agentId,
      context.actionType || 'general',
      context.userId || 'anonymous',
      now.toISOString().split('T')[0],
      String(now.getHours()).padStart(2, '0'),
      String(Math.floor(now.getMinutes() / 15) * 15).padStart(2, '0'),
    ];
    return parts.join(':');
  }

  private buildResolveContext(context: AssemblyContext): Record<string, unknown> {
    const now = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return {
      agent: {
        id: context.agentId,
        name: context.agentName,
        role: context.agentRole,
        department: context.agentDepartment,
        tier: context.agentTier,
        model: context.agentModel,
        autonomy: context.agentAutonomy,
      },
      user: context.userId ? {
        id: context.userId,
        name: context.userName || 'Unknown',
        email: context.userEmail,
        tier: context.userTier,
      } : undefined,
      conversation: context.conversationId ? {
        id: context.conversationId,
        messageCount: context.messageCount,
      } : undefined,
      current: {
        date: now.toISOString().split('T')[0],
        time: now.toTimeString().split(' ')[0],
        dayOfWeek: days[now.getDay()],
      },
      env: {},
      action: context.actionType ? {
        type: context.actionType,
        payload: context.actionPayload,
      } : undefined,
    };
  }

  private buildDegraded(context: AssemblyContext, reason: string): AssembledPrompt {
    const degradedPrompt = this.readPromptFile('base', 'v1');
    const content = (degradedPrompt || 'You are an AI assistant for the Business OS.')
      + '\n\n[DEGRADED MODE] ' + reason;

    return {
      id: `degraded:${context.agentId}`,
      agentId: context.agentId,
      actionType: context.actionType,
      content,
      totalTokens: this.resolver.estimateTokens(content),
      layersUsed: [],
      versions: {} as Record<string, string>,
      assembledAt: new Date().toISOString(),
      cacheKey: `degraded:${context.agentId}:${new Date().toISOString()}`,
      degraded: true,
    };
  }

  warmCache(contexts: AssemblyContext[]): number {
    let warmed = 0;
    for (const ctx of contexts) {
      try {
        this.assemble(ctx);
        warmed++;
      } catch {
        // skip individual failures during warm-up
      }
    }
    return warmed;
  }

  health(): { status: string; cacheSize: number; config: string } {
    return {
      status: this.store.getConfig().enabled ? 'healthy' : 'disabled',
      cacheSize: this.cache.size(),
      config: `${this.store.getConfig().defaultBaseVersion} / ${this.store.getConfig().defaultSafetyVersion}`,
    };
  }
}

export const promptEngine = new PromptAssemblyEngine();
