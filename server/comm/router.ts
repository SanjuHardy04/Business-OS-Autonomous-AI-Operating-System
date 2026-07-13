import type { AgentInfo, Message } from './types';
import type { CommStore } from './store';

export interface RouteResult {
  recipients: string[];
  failed: { recipient: string; reason: string }[];
}

export class MessageRouter {
  private store: CommStore;

  constructor(store: CommStore) {
    this.store = store;
  }

  resolveRoute(message: Message): RouteResult {
    const result: RouteResult = { recipients: [], failed: [] };
    const rawRecipient = message.recipient;

    if (rawRecipient === '*') {
      const allAgents = this.store.getActiveAgents();
      for (const agent of allAgents) {
        if (agent.agentId !== message.sender) {
          result.recipients.push(agent.agentId);
        }
      }
      return result;
    }

    if (rawRecipient.startsWith('dept:')) {
      const dept = rawRecipient.slice(5);
      const agents = this.store.getActiveAgents()
        .filter(a => a.department === dept && a.agentId !== message.sender);
      for (const agent of agents) {
        result.recipients.push(agent.agentId);
      }
      if (result.recipients.length === 0) {
        result.failed.push({ recipient: rawRecipient, reason: 'no_active_agents_in_department' });
      }
      return result;
    }

    if (rawRecipient.startsWith('role:')) {
      const role = rawRecipient.slice(5);
      const agents = this.store.getActiveAgents()
        .filter(a => a.roles.includes(role) && a.agentId !== message.sender);
      for (const agent of agents) {
        result.recipients.push(agent.agentId);
      }
      if (result.recipients.length === 0) {
        result.failed.push({ recipient: rawRecipient, reason: 'no_active_agents_with_role' });
      }
      return result;
    }

    const direct = this.store.getAgent(rawRecipient);
    if (direct && direct.status === 'active') {
      result.recipients.push(rawRecipient);
    } else if (direct && direct.status === 'paused') {
      result.failed.push({ recipient: rawRecipient, reason: 'recipient_paused' });
    } else if (direct && direct.status === 'zombie') {
      result.failed.push({ recipient: rawRecipient, reason: 'recipient_zombie' });
    } else {
      result.failed.push({ recipient: rawRecipient, reason: 'unknown_recipient' });
    }

    return result;
  }
}
