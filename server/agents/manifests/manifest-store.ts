import { readFile, writeFile, readdir, unlink, mkdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { existsSync } from 'node:fs';
import { dump, load } from 'js-yaml';
import { AgentManifest, AgentManifestSchema } from './manifest-types';
import { seeds } from './manifest-seeds';

export class ManifestStore {
  private dir: string;
  private cache: Map<string, AgentManifest> = new Map();

  constructor(dir: string) {
    this.dir = dir;
  }

  async init(): Promise<void> {
    if (!existsSync(this.dir)) {
      await mkdir(this.dir, { recursive: true });
    }
    for (const seed of seeds) {
      const path = join(this.dir, `${seed.id}.yaml`);
      if (!existsSync(path)) {
        const yaml = dump(seed as unknown as Record<string, unknown>, {
          indent: 2,
          lineWidth: 120,
          noRefs: true,
          sortKeys: false,
        });
        await writeFile(path, yaml, 'utf-8');
      }
    }
    await this.reload();
  }

  async reload(): Promise<void> {
    this.cache.clear();
    const files = await readdir(this.dir);
    for (const file of files) {
      if (extname(file).toLowerCase() !== '.yaml') continue;
      const id = basename(file, '.yaml');
      if (!/^[a-z0-9-]+$/.test(id)) continue;
      try {
        const raw = await readFile(join(this.dir, file), 'utf-8');
        const parsed = load(raw) as Record<string, unknown>;
        const manifest = AgentManifestSchema.parse(parsed);
        this.cache.set(id, manifest);
      } catch {
        // skip invalid manifests
      }
    }
  }

  get(id: string): AgentManifest | undefined {
    return this.cache.get(id);
  }

  list(): AgentManifest[] {
    return [...this.cache.values()];
  }

  async set(manifest: AgentManifest): Promise<void> {
    const validated = AgentManifestSchema.parse(manifest);
    const path = join(this.dir, `${validated.id}.yaml`);
    const yaml = dump(validated as unknown as Record<string, unknown>, {
      indent: 2,
      lineWidth: 120,
      noRefs: true,
      sortKeys: false,
    });
    await writeFile(path, yaml, 'utf-8');
    this.cache.set(validated.id, validated);
  }

  async delete(id: string): Promise<boolean> {
    if (!this.cache.has(id)) return false;
    const path = join(this.dir, `${id}.yaml`);
    if (existsSync(path)) {
      await unlink(path);
    }
    this.cache.delete(id);
    return true;
  }

  getHealth() {
    return { count: this.cache.size, dir: this.dir };
  }
}
