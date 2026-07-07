const agentModelOverrides: Record<string, string> = {};

export function getAgentModelOverride(agentId: string): string | null {
  return agentModelOverrides[agentId] || null;
}

export function setAgentModelOverride(agentId: string, model: string | null) {
  if (model) agentModelOverrides[agentId] = model;
  else delete agentModelOverrides[agentId];
}

export function getAllAgentModelOverrides(): Record<string, string> {
  return { ...agentModelOverrides };
}
