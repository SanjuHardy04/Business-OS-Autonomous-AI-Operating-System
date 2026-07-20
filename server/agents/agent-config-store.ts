import { existsSync, readFileSync, writeFileSync, readdirSync, unlinkSync, renameSync, mkdirSync } from 'fs';
import { join, basename } from 'path';
import { BUSINESS_OS_DIR } from '../config';
import { logger } from '../observability/logger';
import { AgentConfigSchema, type AgentConfig } from './agent-config-types';
import { ShieldEngine } from '../shields/shield-engine';

function agentsConfigDir(): string {
  return join(BUSINESS_OS_DIR, 'agents');
}

function assertSafeConfigId(id: string): void {
  if (!id || id !== basename(id) || id.includes('/') || id.includes('\\') || id.includes('..')) {
    throw new Error(`Invalid agent config id (path traversal blocked): ${id}`);
  }
}

function configFilePath(id: string): string {
  return join(agentsConfigDir(), `${id}.json`);
}

const globalStore: Map<string, AgentConfig> = new Map();
let initialized = false;

export class AgentConfigStore {
  init(): number {
    if (initialized) return globalStore.size;
    const dir = agentsConfigDir();
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    let loaded = 0;
    try {
      const files = readdirSync(dir).filter(f => f.endsWith('.json'));
      for (const file of files) {
        const id = file.replace(/\.json$/, '');
        const fp = join(dir, file);
        try {
          const raw = readFileSync(fp, 'utf-8');
          const parsed: unknown = JSON.parse(raw);
          const config = AgentConfigSchema.parse(parsed);
          globalStore.set(id, config);
          loaded++;
        } catch (err) {
          logger.error('agent-config-store', `Failed to load agent config ${file}`, {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } catch (err) {
      logger.error('agent-config-store', 'Failed to read agents config directory', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
    initialized = true;
    logger.info('agent-config-store', `Loaded ${loaded} agent configs`);
    return loaded;
  }

  get(id: string): AgentConfig | undefined {
    return globalStore.get(id);
  }

  getAll(): AgentConfig[] {
    return Array.from(globalStore.values());
  }

  list(): string[] {
    return Array.from(globalStore.keys());
  }

  save(config: AgentConfig): AgentConfig {
    ShieldEngine.getInstance().checkSeal();
    assertSafeConfigId(config.id);
    const validated = AgentConfigSchema.parse(config);
    const dir = agentsConfigDir();
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const fp = configFilePath(validated.id);
    const tmp = fp + '.tmp';
    writeFileSync(tmp, JSON.stringify(validated, null, 2), 'utf-8');
    if (existsSync(fp)) unlinkSync(fp);
    renameSync(tmp, fp);
    globalStore.set(validated.id, validated);
    return validated;
  }

  delete(id: string): boolean {
    ShieldEngine.getInstance().checkSeal();
    assertSafeConfigId(id);
    const fp = configFilePath(id);
    if (existsSync(fp)) {
      unlinkSync(fp);
    }
    return globalStore.delete(id);
  }

  has(id: string): boolean {
    return globalStore.has(id);
  }

  get size(): number {
    return globalStore.size;
  }

  clear(): void {
    ShieldEngine.getInstance().checkSeal();
    globalStore.clear();
  }

  reset(): void {
    ShieldEngine.getInstance().checkSeal();
    globalStore.clear();
    initialized = false;
  }
}

export const agentConfigStore = new AgentConfigStore();
