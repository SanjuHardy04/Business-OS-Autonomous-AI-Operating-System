import * as fs from 'fs';
import * as path from 'path';
import {
  PromptFile,
  PromptMetadata,
  PromptAssemblyConfig,
  AssembledPrompt,
  PromptTestResult,
  PROMPT_DIR,
  STORE_FILE,
  ASSEMBLY_CONFIG_FILE,
  VERSION_HISTORY_FILE,
  TEST_RESULTS_FILE,
  CACHE_FILE,
  DEFAULT_ASSEMBLY_CONFIG,
} from './types';

export class PromptStore {
  private dataDir: string;

  constructor(dataDir: string = path.join(PROMPT_DIR, 'store')) {
    this.dataDir = dataDir;
    this.ensureDir();
  }

  private ensureDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  private storePath(filename: string): string {
    return path.join(this.dataDir, filename);
  }

  private readJson<T>(filename: string, fallback: T): T {
    try {
      const filePath = this.storePath(filename);
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJson<T>(filename: string, data: T): boolean {
    try {
      const filePath = this.storePath(filename);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = filePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmp, filePath);
      return true;
    } catch {
      return false;
    }
  }

  private appendJsonl(filename: string, entry: Record<string, unknown>): boolean {
    try {
      const filePath = this.storePath(filename);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf-8');
      return true;
    } catch {
      return false;
    }
  }

  private readJsonl<T>(filename: string): T[] {
    try {
      const filePath = this.storePath(filename);
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf-8');
      return raw.split('\n').filter(Boolean).map(line => JSON.parse(line) as T);
    } catch {
      return [];
    }
  }

  getConfig(): PromptAssemblyConfig {
    return this.readJson<PromptAssemblyConfig>(ASSEMBLY_CONFIG_FILE, DEFAULT_ASSEMBLY_CONFIG);
  }

  saveConfig(config: PromptAssemblyConfig): boolean {
    return this.writeJson(ASSEMBLY_CONFIG_FILE, config);
  }

  getPromptMetadata(): PromptMetadata[] {
    const files = this.readJson<PromptMetadata[]>(STORE_FILE, []);
    return files;
  }

  savePromptMetadata(metadata: PromptMetadata[]): boolean {
    return this.writeJson(STORE_FILE, metadata);
  }

  addPromptMetadata(meta: PromptMetadata): boolean {
    const existing = this.getPromptMetadata();
    const idx = existing.findIndex(m => m.id === meta.id);
    if (idx >= 0) {
      existing[idx] = meta;
    } else {
      existing.push(meta);
    }
    return this.writeJson(STORE_FILE, existing);
  }

  getCachedAssemblies(): AssembledPrompt[] {
    return this.readJsonl<AssembledPrompt>(CACHE_FILE).slice(-500);
  }

  cacheAssembly(assembled: AssembledPrompt): boolean {
    return this.appendJsonl(CACHE_FILE, assembled as unknown as Record<string, unknown>);
  }

  clearCache(): boolean {
    try {
      const filePath = this.storePath(CACHE_FILE);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return true;
    } catch {
      return false;
    }
  }

  logVersionChange(entry: { from: string; to: string; agentId: string; reason: string; timestamp: string }): boolean {
    return this.appendJsonl(VERSION_HISTORY_FILE, entry);
  }

  getVersionHistory(): Array<{ from: string; to: string; agentId: string; reason: string; timestamp: string }> {
    return this.readJsonl(VERSION_HISTORY_FILE);
  }

  saveTestResult(result: PromptTestResult): boolean {
    return this.appendJsonl(TEST_RESULTS_FILE, result as unknown as Record<string, unknown>);
  }

  getTestResults(): PromptTestResult[] {
    return this.readJsonl<PromptTestResult>(TEST_RESULTS_FILE).slice(-1000);
  }

  getLatestTestResult(promptId: string): PromptTestResult | null {
    const results = this.getTestResults().filter(r => r.promptId === promptId);
    return results.length > 0 ? results[results.length - 1] : null;
  }

  health(): { promptFileCount: number; cachedAssemblies: number; versionHistoryCount: number; testResultCount: number } {
    return {
      promptFileCount: this.getPromptMetadata().length,
      cachedAssemblies: this.getCachedAssemblies().length,
      versionHistoryCount: this.getVersionHistory().length,
      testResultCount: this.getTestResults().length,
    };
  }

  reset(): boolean {
    try {
      const files = [STORE_FILE, CACHE_FILE, VERSION_HISTORY_FILE, TEST_RESULTS_FILE, ASSEMBLY_CONFIG_FILE];
      for (const f of files) {
        const fp = this.storePath(f);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
      this.saveConfig(DEFAULT_ASSEMBLY_CONFIG);
      return true;
    } catch {
      return false;
    }
  }
}

export const promptStore = new PromptStore();
