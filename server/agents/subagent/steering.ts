import type { SubagentRecord } from './spawn'

export interface SteeringResult {
  action: 'continue' | 'pause' | 'stop' | 'escalate'
  reason: string
  escalateTo?: string
}

export class SubagentSteering {
  private maxConsecutiveFailures: number
  private maxTotalFailures: number
  private escalationAgentId: string | undefined

  constructor(config?: {
    maxConsecutiveFailures?: number
    maxTotalFailures?: number
    escalationAgentId?: string
  }) {
    this.maxConsecutiveFailures = config?.maxConsecutiveFailures ?? 2
    this.maxTotalFailures = config?.maxTotalFailures ?? 3
    this.escalationAgentId = config?.escalationAgentId
  }

  evaluate(records: SubagentRecord[]): SteeringResult {
    if (records.length === 0) {
      return { action: 'continue', reason: 'No records to evaluate' }
    }

    const failed = records.filter(r => r.status === 'failed')
    const timedOut = records.filter(r => r.status === 'timed_out')
    const orphaned = records.filter(r => r.status === 'orphaned')
    const completed = records.filter(r => r.status === 'completed')
    const totalFailures = failed.length + timedOut.length

    const sorted = [...records].sort((a, b) => (a.completedAt ?? a.startedAt) - (b.completedAt ?? b.startedAt))
    let consecutiveFailures = 0
    for (const r of sorted) {
      if (r.status === 'failed' || r.status === 'timed_out') {
        consecutiveFailures++
      } else if (r.status === 'completed') {
        consecutiveFailures = 0
      }
    }

    if (totalFailures >= this.maxTotalFailures) {
      if (this.escalationAgentId) {
        return {
          action: 'escalate',
          reason: `${totalFailures}/${this.maxTotalFailures} total failures, escalating to ${this.escalationAgentId}`,
          escalateTo: this.escalationAgentId,
        }
      }
      return {
        action: 'stop',
        reason: `${totalFailures}/${this.maxTotalFailures} total failures, stopping`,
      }
    }

    if (consecutiveFailures >= this.maxConsecutiveFailures) {
      return {
        action: 'pause',
        reason: `${consecutiveFailures} consecutive failures`,
      }
    }

    if (orphaned.length > 0 && completed.length === records.length - orphaned.length && totalFailures === 0) {
      return {
        action: 'continue',
        reason: `Continue: ${completed.length}/${records.length} completed, ${orphaned.length} orphaned`,
      }
    }

    return {
      action: 'continue',
      reason: `Continue: ${completed.length}/${records.length} completed, ${totalFailures} failures`,
    }
  }
}
