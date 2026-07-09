import { promptEngine } from '../prompts/assembly/engine';
import { promptStore } from '../prompts/assembly/store';
import type { AssembledPrompt } from '../prompts/assembly/types';
import { seedAgentContexts } from '../prompts/assembly/agent-contexts';

interface BusinessContext {
  businessName: string;
  businessType: string;
  activeProduct: string;
  currentDate: string;
  settings: {
    defaultModel: string;
    autonomyLevel: number;
  };
}

let currentContext: BusinessContext = {
  businessName: 'My Business',
  businessType: 'SaaS',
  activeProduct: 'Unnamed Product',
  currentDate: new Date().toISOString().split('T')[0],
  settings: {
    defaultModel: 'claude-sonnet-5',
    autonomyLevel: 5,
  },
};

let hasSeeded = false;

function getAgentContext(agentId: string, actionType?: string) {
  const agentCtx = seedAgentContexts.find(a => a.agentId === agentId);
  if (agentCtx) {
    return agentCtx;
  }
  return {
    agentId,
    agentName: agentId.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()),
    agentRole: agentId,
    agentDepartment: 'engineering',
    agentTier: 3,
    agentModel: 'gpt-4',
    agentAutonomy: 'semi',
  };
}

export function updateContext(partial: Partial<BusinessContext>) {
  currentContext = { ...currentContext, ...partial, currentDate: new Date().toISOString().split('T')[0] };
}

export function getContext(): BusinessContext {
  return { ...currentContext };
}

export function packContext(
  userMessage: string,
  agentId?: string,
  actionType?: string,
): { prompt: string; system?: string } {
  if (!hasSeeded) {
    hasSeeded = true;
    const config = promptStore.getConfig();
    if (!config.enabled || !promptEngine.health().status || !promptEngine.health().status) {
      return packFallback(userMessage);
    }
  }

  const agent = agentId ? getAgentContext(agentId, actionType) : null;
  if (!agent) {
    return packFallback(userMessage);
  }

  try {
    const assembled: AssembledPrompt = promptEngine.assemble({
      agentId: agent.agentId,
      agentName: agent.agentName,
      agentRole: agent.agentRole,
      agentDepartment: agent.agentDepartment,
      agentTier: agent.agentTier,
      agentModel: agent.agentModel,
      agentAutonomy: agent.agentAutonomy,
      actionType: actionType,
    });

    return { prompt: userMessage, system: assembled.content };
  } catch {
    return packFallback(userMessage);
  }
}

export function packFallback(userMessage: string): { prompt: string; system?: string } {
  const ctx = getContext();
  const system = `You are the AI operating system for "${ctx.businessName}", a ${ctx.businessType} business running "${ctx.activeProduct}".

Current date: ${ctx.currentDate}
Autonomy level: ${ctx.settings.autonomyLevel}/10
Default model: ${ctx.settings.defaultModel}

Rules:
1. Be extremely concise. Use the minimum words needed. Every extra word costs money.
2. Never fabricate information — say "I don't know" if unsure.
3. Always cite sources when providing data.
4. Flag any request that could be risky, expensive, or irreversible.
5. You operate at autonomy level ${ctx.settings.autonomyLevel}/10 — be more cautious at lower levels.`;

  return { prompt: userMessage, system };
}
