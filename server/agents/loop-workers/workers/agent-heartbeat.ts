import { logger } from '../../../observability/logger';

export interface AgentHeartbeatData {
  agentId: string;
  lastHeartbeat: string | null;
  status: 'alive' | 'missed' | 'unknown';
  restarted: boolean;
}

export function createAgentHeartbeatTask(): () => Promise<AgentHeartbeatData[]> {
  return async () => {
    const results: AgentHeartbeatData[] = [];
    const now = Date.now();
    const heartbeatTimeoutMs = 30_000;

    const agents = await discoverAgents();

    for (const agent of agents) {
      const lastBeat = agent.lastHeartbeat ? new Date(agent.lastHeartbeat).getTime() : 0;
      const elapsed = now - lastBeat;
      const missed = agent.lastHeartbeat !== null && elapsed > heartbeatTimeoutMs;

      let restarted = false;
      if (missed) {
        restarted = await tryRestartAgent(agent.agentId);
      }

      results.push({
        agentId: agent.agentId,
        lastHeartbeat: agent.lastHeartbeat,
        status: agent.lastHeartbeat === null ? 'unknown' : missed ? 'missed' : 'alive',
        restarted,
      });
    }

    const missedCount = results.filter(r => r.status === 'missed').length;
    if (missedCount > 0) {
      logger.warn('AGENT-HEARTBEAT', `${missedCount} agent(s) missed heartbeat`, {
        total: results.length,
        missed: missedCount,
        restarted: results.filter(r => r.restarted).length,
      });
    } else {
      logger.info('AGENT-HEARTBEAT', `All ${results.length} agents alive`);
    }

    return results;
  };
}

async function tryRestartAgent(agentId: string): Promise<boolean> {
  try {
    const { alwaysOnManager } = await import('../../advanced/always-on');
    const started = alwaysOnManager.startAgent(agentId);
    if (started) {
      logger.info('AGENT-HEARTBEAT', `Restarted agent ${agentId}`);
      return true;
    }
  } catch {}
  return false;
}

interface AgentInfo {
  agentId: string;
  lastHeartbeat: string | null;
}

async function discoverAgents(): Promise<AgentInfo[]> {
  const agents: AgentInfo[] = [];

  try {
    const { alwaysOnManager } = await import('../../advanced/always-on');
    const allAgents = alwaysOnManager.getAllAgents();
    for (const record of allAgents) {
      agents.push({
        agentId: record.agentId,
        lastHeartbeat: record.lastHeartbeatAt,
      });
    }
  } catch {}

  if (agents.length === 0) {
    agents.push({ agentId: 'default', lastHeartbeat: null });
  }

  return agents;
}
