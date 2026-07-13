import type { Context, CreateContext } from './types';
import { ContextSchema, generateContextId } from './types';
import type { CommStore } from './store';

export interface ConflictDetection {
  hasConflict: boolean;
  conflictingMessages: { messageId: string; agentId: string; summary: string }[];
  recommendation: string;
}

export class ContextManager {
  private store: CommStore;

  constructor(store: CommStore) {
    this.store = store;
  }

  createContext(creatorId: string, input: CreateContext): Context | null {
    const context: Context = {
      contextId: generateContextId(),
      type: input.type,
      title: input.title,
      createdBy: creatorId,
      participantIds: [...new Set([creatorId, ...input.participantIds])],
      thread: [],
      created: new Date().toISOString(),
      resolvedAt: null,
      status: 'active',
      metadata: input.metadata,
    };

    const parsed = ContextSchema.safeParse(context);
    if (!parsed.success) return null;

    if (this.store.createContext(parsed.data)) {
      return parsed.data;
    }
    return null;
  }

  getContext(contextId: string): Context | null {
    return this.store.getContext(contextId);
  }

  addParticipant(contextId: string, agentId: string): Context | null {
    const context = this.store.getContext(contextId);
    if (!context) return null;
    if (context.participantIds.includes(agentId)) return context;
    context.participantIds.push(agentId);
    return this.store.updateContext(contextId, {
      participantIds: context.participantIds,
    });
  }

  removeParticipant(contextId: string, agentId: string): Context | null {
    const context = this.store.getContext(contextId);
    if (!context) return null;
    context.participantIds = context.participantIds.filter(id => id !== agentId);
    return this.store.updateContext(contextId, {
      participantIds: context.participantIds,
    });
  }

  addMessageToContext(contextId: string, messageId: string): boolean {
    return this.store.appendToContextThread(contextId, messageId);
  }

  resolveContext(contextId: string): Context | null {
    return this.store.updateContext(contextId, {
      status: 'resolved',
      resolvedAt: new Date().toISOString(),
    });
  }

  archiveContext(contextId: string): Context | null {
    return this.store.updateContext(contextId, {
      status: 'archived',
    });
  }

  listActiveContexts(participantId?: string): Context[] {
    return this.store.listContexts(participantId)
      .filter(c => c.status === 'active');
  }

  listResolvedContexts(participantId?: string): Context[] {
    return this.store.listContexts(participantId)
      .filter(c => c.status === 'resolved');
  }

  detectConflict(contextId: string): ConflictDetection {
    const context = this.store.getContext(contextId);
    if (!context) {
      return {
        hasConflict: false,
        conflictingMessages: [],
        recommendation: 'Context not found',
      };
    }

    const thread = context.thread;
    if (thread.length < 2) {
      return {
        hasConflict: false,
        conflictingMessages: [],
        recommendation: 'Not enough messages to detect conflict',
      };
    }

    const conflictingMessages: { messageId: string; agentId: string; summary: string }[] = [];
    const decisions: Map<string, string> = new Map();

    for (const messageId of thread) {
      try {
        const inboxes = this.store.getActiveAgents();
        for (const agent of inboxes) {
          const msgs = this.store.readInbox(agent.agentId, 100);
          const found = msgs.find(m => m.messageId === messageId);
          if (found) {
            const payload = found.payload;
            if (payload.type === 'task_request' && 'taskName' in payload) {
              const taskName = (payload as { taskName: string }).taskName;
              const existingDecision = decisions.get(taskName);
              if (existingDecision && existingDecision !== found.sender) {
                conflictingMessages.push({
                  messageId,
                  agentId: found.sender,
                  summary: `Conflicting decision on "${taskName}": ${found.sender} vs ${existingDecision}`,
                });
              }
              decisions.set(taskName, found.sender);
            }
            break;
          }
        }
      } catch {
        continue;
      }
    }

    return {
      hasConflict: conflictingMessages.length > 0,
      conflictingMessages,
      recommendation: conflictingMessages.length > 0
        ? 'Conflicting decisions detected. Recommend reviewing with Master Orchestrator before proceeding.'
        : 'No conflicts detected.',
    };
  }
}
