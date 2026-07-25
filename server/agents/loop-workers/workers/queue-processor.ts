import { logger } from '../../../observability/logger';
import { agentQueue } from '../../queue';

export interface QueueProcessorConfig {
  maxConcurrent: number;
}

export function createQueueProcessorTask(config: QueueProcessorConfig): () => Promise<void> {
  let processing = false;

  return async () => {
    if (processing) return;
    processing = true;
    try {
      const stats = agentQueue.stats();
      if (stats.totalQueued === 0) return;

      const agentIds = Object.keys(stats.perAgent);
      for (const agentId of agentIds) {
        const agentStats = stats.perAgent[agentId];
        if (!agentStats || agentStats.queued === 0) continue;

        const toProcess = Math.min(agentStats.queued, config.maxConcurrent);
        for (let i = 0; i < toProcess; i++) {
          const task = agentQueue.dequeue(agentId);
          if (!task) break;

          try {
            const { agentRuntime } = await import('../../agent-runtime');
            await agentRuntime.run({ agentId: task.agentId, task: task.task });
            agentQueue.complete(task.id, 'Completed by loop worker');
            logger.info('QUEUE-PROCESSOR', 'Task completed', { taskId: task.id, agentId: task.agentId });
          } catch (err) {
            agentQueue.fail(task.id, (err as Error)?.message ?? String(err));
            logger.error('QUEUE-PROCESSOR', 'Task failed', { taskId: task.id, agentId: task.agentId, error: (err as Error)?.message });
          }
        }
      }
    } finally {
      processing = false;
    }
  };
}
