import * as crypto from 'crypto';
import { ShieldEngine } from '../../shields/shield-engine';

export type AuditEventType =
  | 'tool_call'
  | 'tool_result'
  | 'llm_input'
  | 'llm_output'
  | 'llm_error'
  | 'decision'
  | 'error'
  | 'state_change'
  | 'permission_check'
  | 'auth_event';

export interface AuditEntry {
  index: number;
  timestamp: string;
  agentId: string;
  eventType: AuditEventType;
  data: Record<string, unknown>;
  previousHash: string;
  hash: string;
}

export interface AuditQuery {
  agentId?: string;
  eventType?: AuditEventType;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface AuditTrailHealth {
  totalEntries: number;
  startTime: string | null;
  endTime: string | null;
  uniqueAgents: number;
  tampered: boolean;
}

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

function sha256(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function serializeEntry(e: Omit<AuditEntry, 'hash'>): string {
  return `${e.index}|${e.timestamp}|${e.agentId}|${e.eventType}|${JSON.stringify(e.data)}|${e.previousHash}`;
}

function computeHash(entry: Omit<AuditEntry, 'hash'>): string {
  return sha256(serializeEntry(entry));
}

export class AuditTrail {
  private chain: AuditEntry[] = [];
  private maxEntries: number;

  constructor(maxEntries: number = 100000) {
    this.maxEntries = maxEntries;
  }

  append(
    agentId: string,
    eventType: AuditEventType,
    data: Record<string, unknown>,
  ): AuditEntry {
    if (this.chain.length >= this.maxEntries) {
      this.chain.shift();
    }

    const previousHash = this.chain.length > 0
      ? this.chain[this.chain.length - 1].hash
      : GENESIS_HASH;

    const entry: AuditEntry = {
      index: this.chain.length,
      timestamp: new Date().toISOString(),
      agentId,
      eventType,
      data: { ...data },
      previousHash,
      hash: '',
    };

    entry.hash = computeHash({
      index: entry.index,
      timestamp: entry.timestamp,
      agentId: entry.agentId,
      eventType: entry.eventType,
      data: entry.data,
      previousHash: entry.previousHash,
    });

    this.chain.push(entry);
    return JSON.parse(JSON.stringify(entry));
  }

  query(query?: AuditQuery): AuditEntry[] {
    let results = [...this.chain];

    if (query?.agentId) {
      results = results.filter(e => e.agentId === query.agentId);
    }
    if (query?.eventType) {
      results = results.filter(e => e.eventType === query.eventType);
    }
    if (query?.from) {
      results = results.filter(e => e.timestamp >= query.from!);
    }
    if (query?.to) {
      results = results.filter(e => e.timestamp <= query.to!);
    }

    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? results.length;

    return results.slice(offset, offset + limit);
  }

  getByAgent(agentId: string): AuditEntry[] {
    return this.query({ agentId });
  }

  getByAgentAndType(agentId: string, eventType: AuditEventType): AuditEntry[] {
    return this.query({ agentId, eventType });
  }

  getByTimeRange(from: string, to: string): AuditEntry[] {
    return this.query({ from, to });
  }

  getByEventType(eventType: AuditEventType): AuditEntry[] {
    return this.query({ eventType });
  }

  getEntry(index: number): AuditEntry | undefined {
    return this.chain[index];
  }

  getRecent(count: number): AuditEntry[] {
    return this.chain.slice(-count).reverse();
  }

  getStats(): { total: number; byAgent: Record<string, number>; byType: Record<string, number> } {
    const byAgent: Record<string, number> = {};
    const byType: Record<string, number> = {};
    for (const entry of this.chain) {
      byAgent[entry.agentId] = (byAgent[entry.agentId] || 0) + 1;
      byType[entry.eventType] = (byType[entry.eventType] || 0) + 1;
    }
    return { total: this.chain.length, byAgent, byType };
  }

  verifyIntegrity(): { valid: boolean; tamperedIndex?: number; details?: string } {
    for (let i = 0; i < this.chain.length; i++) {
      const entry = this.chain[i];

      const expectedPreviousHash = i === 0
        ? GENESIS_HASH
        : this.chain[i - 1].hash;

      if (entry.previousHash !== expectedPreviousHash) {
        return {
          valid: false,
          tamperedIndex: i,
          details: `Entry ${i} has invalid previousHash: expected ${expectedPreviousHash}, got ${entry.previousHash}`,
        };
      }

      const expectedHash = computeHash({
        index: entry.index,
        timestamp: entry.timestamp,
        agentId: entry.agentId,
        eventType: entry.eventType,
        data: entry.data,
        previousHash: entry.previousHash,
      });

      if (entry.hash !== expectedHash) {
        return {
          valid: false,
          tamperedIndex: i,
          details: `Entry ${i} has invalid hash: expected ${expectedHash}, got ${entry.hash}`,
        };
      }
    }

    return { valid: true };
  }

  clear(): void {
    ShieldEngine.getInstance().checkSeal();
    this.chain = [];
  }

  exportAll(): AuditEntry[] {
    return this.chain.map(e => ({ ...e }));
  }

  importChain(entries: AuditEntry[]): void {
    ShieldEngine.getInstance().checkSeal();
    this.chain = entries.map(e => ({ ...e }));
  }

  getHealth(): AuditTrailHealth {
    return {
      totalEntries: this.chain.length,
      startTime: this.chain.length > 0 ? this.chain[0].timestamp : null,
      endTime: this.chain.length > 0 ? this.chain[this.chain.length - 1].timestamp : null,
      uniqueAgents: new Set(this.chain.map(e => e.agentId)).size,
      tampered: !this.verifyIntegrity().valid,
    };
  }
}
