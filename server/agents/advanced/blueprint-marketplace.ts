import { z } from 'zod';

// ─── Version Pinning Helpers ──────────────────────────────────────

function parseSemver(v: string): { major: number; minor: number; patch: number } | null {
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return { major: parseInt(m[1], 10), minor: parseInt(m[2], 10), patch: parseInt(m[3], 10) };
}

function satisfiesVersion(version: string, constraint: string): boolean {
  const v = parseSemver(version);
  if (!v) return false;
  if (constraint === '*') return true;
  const exact = parseSemver(constraint);
  if (exact) return version === constraint;
  const caret = constraint.match(/^\^(\d+)\.(\d+)\.(\d+)$/);
  if (caret) {
    const c = { major: parseInt(caret[1], 10), minor: parseInt(caret[2], 10), patch: parseInt(caret[3], 10) };
    if (c.major !== v.major) return false;
    if (v.minor < c.minor) return false;
    if (v.minor === c.minor && v.patch < c.patch) return false;
    return true;
  }
  const tilde = constraint.match(/^~(\d+)\.(\d+)\.(\d+)$/);
  if (tilde) {
    const t = { major: parseInt(tilde[1], 10), minor: parseInt(tilde[2], 10), patch: parseInt(tilde[3], 10) };
    if (t.major !== v.major || t.minor !== v.minor) return false;
    return v.patch >= t.patch;
  }
  const wildcard = constraint.match(/^(\d+)\.(\d+)\.x$/);
  if (wildcard) {
    const w = { major: parseInt(wildcard[1], 10), minor: parseInt(wildcard[2], 10), patch: 0 };
    return v.major === w.major && v.minor === w.minor;
  }
  const majorWildcard = constraint.match(/^(\d+)\.x$/);
  if (majorWildcard) {
    return v.major === parseInt(majorWildcard[1], 10);
  }
  const range = constraint.match(/^>=(\d+\.\d+\.\d+)\s+<(\d+\.\d+\.\d+)$/);
  if (range) {
    const low = parseSemver(range[1]); const high = parseSemver(range[2]);
    if (!low || !high) return false;
    const vn = v.major * 1000000 + v.minor * 1000 + v.patch;
    const ln = low.major * 1000000 + low.minor * 1000 + low.patch;
    const hn = high.major * 1000000 + high.minor * 1000 + high.patch;
    return vn >= ln && vn < hn;
  }
  return false;
}

// ─── Zod Schemas ──────────────────────────────────────────────────

export const BlueprintVersionSchema = z.object({
  version: z.string().min(1),
  changelog: z.string().default(''),
  manifest: z.record(z.string(), z.unknown()).default({}),
  tools: z.array(z.string()).default([]),
  systemPrompt: z.string().default(''),
  promptTemplates: z.record(z.string(), z.string()).default({}),
  createdAt: z.string().optional(),
});
export type BlueprintVersion = z.infer<typeof BlueprintVersionSchema>;

export const BlueprintSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  category: z.string().default('general'),
  tags: z.array(z.string()).default([]),
  author: z.string().default('anonymous'),
  icon: z.string().default('package'),
  sandboxCompat: z.array(z.string()).default([]),
  versions: z.record(z.string(), BlueprintVersionSchema).default({}),
  latestVersion: z.string().default(''),
  publishedAt: z.string(),
  updatedAt: z.string(),
  deprecated: z.boolean().default(false),
  deprecationReason: z.string().default(''),
});
export type Blueprint = z.infer<typeof BlueprintSchema>;

export const PublishBlueprintInputSchema = z.object({
  name: z.string().min(1).max(128),
  description: z.string().default(''),
  category: z.string().default('general'),
  tags: z.array(z.string()).default([]),
  author: z.string().default('anonymous'),
  icon: z.string().default('package'),
  sandboxCompat: z.array(z.string()).default([]),
  version: z.string().min(1),
  changelog: z.string().default(''),
  manifest: z.record(z.string(), z.unknown()).default({}),
  tools: z.array(z.string()).default([]),
  systemPrompt: z.string().default(''),
  promptTemplates: z.record(z.string(), z.string()).default({}),
});
export type PublishBlueprintInput = z.infer<typeof PublishBlueprintInputSchema>;

export const BlueprintSearchQuerySchema = z.object({
  query: z.string().default(''),
  category: z.string().optional(),
  author: z.string().optional(),
  tag: z.string().optional(),
  sandbox: z.string().optional(),
  deprecated: z.boolean().optional(),
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().positive().max(100).default(20),
  sortBy: z.enum(['name', 'publishedAt', 'updatedAt']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type BlueprintSearchQuery = z.infer<typeof BlueprintSearchQuerySchema>;

export const BlueprintMarketplaceConfigSchema = z.object({
  allowAnonymousPublish: z.boolean().default(true),
  maxBlueprintsPerAuthor: z.number().int().positive().default(100),
  maxVersionsPerBlueprint: z.number().int().positive().default(50),
  requireReview: z.boolean().default(false),
});
export type BlueprintMarketplaceConfig = z.infer<typeof BlueprintMarketplaceConfigSchema>;

export const InstallBlueprintInputSchema = z.object({
  blueprintId: z.string().min(1),
  versionConstraint: z.string().default('*'),
  sandboxId: z.string().min(1),
  alias: z.string().optional(),
});
export type InstallBlueprintInput = z.infer<typeof InstallBlueprintInputSchema>;

export const InstalledBlueprintSchema = z.object({
  id: z.string(),
  blueprintId: z.string(),
  version: z.string(),
  versionConstraint: z.string(),
  sandboxId: z.string(),
  alias: z.string(),
  installedAt: z.string(),
  status: z.enum(['active', 'outdated', 'conflicted']).default('active'),
});
export type InstalledBlueprint = z.infer<typeof InstalledBlueprintSchema>;

export const MarketplaceStatsSchema = z.object({
  totalBlueprints: z.number().int().nonnegative(),
  totalVersions: z.number().int().nonnegative(),
  totalInstalls: z.number().int().nonnegative(),
  byCategory: z.record(z.string(), z.number().int().nonnegative()),
  byAuthor: z.record(z.string(), z.number().int().nonnegative()),
  deprecatedCount: z.number().int().nonnegative(),
});
export type MarketplaceStats = z.infer<typeof MarketplaceStatsSchema>;

export const MarketplaceHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalBlueprints: z.number().int().nonnegative(),
  totalInstalls: z.number().int().nonnegative(),
  avgVersionsPerBlueprint: z.number().nonnegative(),
  configOk: z.boolean(),
});
export type MarketplaceHealth = z.infer<typeof MarketplaceHealthSchema>;

// ─── Engine ───────────────────────────────────────────────────────

export class BlueprintMarketplace {
  private blueprints = new Map<string, Blueprint>();
  private installed = new Map<string, InstalledBlueprint>();
  private config: BlueprintMarketplaceConfig;

  constructor(config?: Partial<BlueprintMarketplaceConfig>) {
    this.config = BlueprintMarketplaceConfigSchema.parse(config ?? {});
  }

  getConfig(): BlueprintMarketplaceConfig {
    return { ...this.config };
  }

  updateConfig(partial: Partial<BlueprintMarketplaceConfig>): BlueprintMarketplaceConfig {
    this.config = BlueprintMarketplaceConfigSchema.parse({ ...this.config, ...partial });
    return this.getConfig();
  }

  publish(id: string, input: PublishBlueprintInput): Blueprint {
    const parsed = PublishBlueprintInputSchema.parse(input);
    const now = new Date().toISOString();
    const existing = this.blueprints.get(id);

    if (existing) {
      const versions = Object.keys(existing.versions);
      if (versions.length >= this.config.maxVersionsPerBlueprint) {
        throw new Error(`Max versions (${this.config.maxVersionsPerBlueprint}) reached for blueprint "${id}"`);
      }
      if (existing.versions[parsed.version]) {
        throw new Error(`Version "${parsed.version}" already exists for blueprint "${id}"`);
      }
      const versionEntry: BlueprintVersion = {
        version: parsed.version,
        changelog: parsed.changelog,
        manifest: parsed.manifest,
        tools: parsed.tools,
        systemPrompt: parsed.systemPrompt,
        promptTemplates: parsed.promptTemplates,
        createdAt: now,
      };
      existing.versions[parsed.version] = versionEntry;
      existing.latestVersion = parsed.version;
      existing.updatedAt = now;
      if (parsed.tags) existing.tags = [...new Set([...existing.tags, ...parsed.tags])];
      return { ...existing };
    }

    const versionEntry: BlueprintVersion = {
      version: parsed.version,
      changelog: parsed.changelog,
      manifest: parsed.manifest,
      tools: parsed.tools,
      systemPrompt: parsed.systemPrompt,
      promptTemplates: parsed.promptTemplates,
      createdAt: now,
    };

    const blueprint: Blueprint = {
      id,
      name: parsed.name,
      description: parsed.description,
      category: parsed.category,
      tags: parsed.tags,
      author: parsed.author,
      icon: parsed.icon,
      sandboxCompat: parsed.sandboxCompat,
      versions: { [parsed.version]: versionEntry },
      latestVersion: parsed.version,
      publishedAt: now,
      updatedAt: now,
      deprecated: false,
      deprecationReason: '',
    };

    this.blueprints.set(id, blueprint);
    return { ...blueprint };
  }

  get(id: string, version?: string): Blueprint | undefined {
    const bp = this.blueprints.get(id);
    if (!bp) return undefined;
    if (version) {
      if (!bp.versions[version]) return undefined;
      return { ...bp, latestVersion: version };
    }
    return { ...bp };
  }

  list(filters?: { category?: string; author?: string; tag?: string; sandbox?: string; deprecated?: boolean }): Blueprint[] {
    let result = Array.from(this.blueprints.values());
    if (filters?.category) result = result.filter(b => b.category === filters.category);
    if (filters?.author) result = result.filter(b => b.author === filters.author);
    if (filters?.tag) result = result.filter(b => b.tags.includes(filters.tag!));
    if (filters?.sandbox) result = result.filter(b => b.sandboxCompat.includes(filters.sandbox!));
    if (filters?.deprecated !== undefined) result = result.filter(b => b.deprecated === filters.deprecated);
    return result.map(b => ({ ...b }));
  }

  search(query: Partial<BlueprintSearchQuery>): { total: number; items: Blueprint[] } {
    const q = BlueprintSearchQuerySchema.parse({ query: '', offset: 0, limit: 20, sortBy: 'updatedAt', sortOrder: 'desc', ...query });
    let items = Array.from(this.blueprints.values());
    if (q.query) {
      const lower = q.query.toLowerCase();
      items = items.filter(b =>
        b.id.toLowerCase().includes(lower) ||
        b.name.toLowerCase().includes(lower) ||
        b.description.toLowerCase().includes(lower) ||
        b.tags.some(t => t.toLowerCase().includes(lower))
      );
    }
    if (q.category) items = items.filter(b => b.category === q.category);
    if (q.author) items = items.filter(b => b.author === q.author);
    if (q.tag) items = items.filter(b => b.tags.includes(q.tag!));
    if (q.sandbox) items = items.filter(b => b.sandboxCompat.includes(q.sandbox!));
    if (q.deprecated !== undefined) items = items.filter(b => b.deprecated === q.deprecated);
    const total = items.length;
    items.sort((a, b) => {
      const dir = q.sortOrder === 'asc' ? 1 : -1;
      if (q.sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      return (new Date(a[q.sortBy]).getTime() - new Date(b[q.sortBy]).getTime()) * dir;
    });
    const sliced = items.slice(q.offset, q.offset + q.limit).map(b => ({ ...b }));
    return { total, items: sliced };
  }

  resolveVersion(blueprintId: string, constraint: string): string | undefined {
    const bp = this.blueprints.get(blueprintId);
    if (!bp) return undefined;
    const versions = Object.keys(bp.versions);
    const satisfying = versions.filter(v => satisfiesVersion(v, constraint));
    if (satisfying.length === 0) return undefined;
    satisfying.sort().reverse();
    return satisfying[0];
  }

  pin(blueprintId: string, constraint: string): { version: string; constraint: string } | undefined {
    const resolved = this.resolveVersion(blueprintId, constraint);
    if (!resolved) return undefined;
    return { version: resolved, constraint };
  }

  getVersion(blueprintId: string, versionConstraint: string): BlueprintVersion | undefined {
    const bp = this.blueprints.get(blueprintId);
    if (!bp) return undefined;
    const resolved = this.resolveVersion(blueprintId, versionConstraint);
    if (!resolved) return undefined;
    const v = bp.versions[resolved];
    return v ? { ...v } : undefined;
  }

  deprecate(id: string, reason?: string): boolean {
    const bp = this.blueprints.get(id);
    if (!bp) return false;
    bp.deprecated = true;
    bp.deprecationReason = reason ?? '';
    bp.updatedAt = new Date().toISOString();
    return true;
  }

  undeprecate(id: string): boolean {
    const bp = this.blueprints.get(id);
    if (!bp) return false;
    bp.deprecated = false;
    bp.deprecationReason = '';
    bp.updatedAt = new Date().toISOString();
    return true;
  }

  unpublish(id: string): boolean {
    return this.blueprints.delete(id);
  }

  install(input: Partial<InstallBlueprintInput>): InstalledBlueprint {
    const parsed = InstallBlueprintInputSchema.parse({ versionConstraint: '*', ...input });
    const resolved = this.resolveVersion(parsed.blueprintId, parsed.versionConstraint);
    if (!resolved) {
      throw new Error(`No version of "${parsed.blueprintId}" satisfies constraint "${parsed.versionConstraint}"`);
    }
    const installKey = `${parsed.sandboxId}:${parsed.blueprintId}`;
    const alias = parsed.alias ?? parsed.blueprintId;
    const now = new Date().toISOString();
    const record: InstalledBlueprint = {
      id: installKey,
      blueprintId: parsed.blueprintId,
      version: resolved,
      versionConstraint: parsed.versionConstraint,
      sandboxId: parsed.sandboxId,
      alias,
      installedAt: now,
      status: 'active',
    };
    this.installed.set(installKey, record);
    return { ...record };
  }

  uninstall(sandboxId: string, blueprintId: string): boolean {
    return this.installed.delete(`${sandboxId}:${blueprintId}`);
  }

  getInstalled(sandboxId?: string): InstalledBlueprint[] {
    let result = Array.from(this.installed.values());
    if (sandboxId) result = result.filter(i => i.sandboxId === sandboxId);
    return result.map(i => ({ ...i }));
  }

  checkOutdated(sandboxId: string): { installed: InstalledBlueprint; latestVersion: string; isOutdated: boolean }[] {
    const installed = this.getInstalled(sandboxId);
    return installed.map(i => {
      const bp = this.blueprints.get(i.blueprintId);
      const isOutdated = bp ? i.version !== bp.latestVersion : false;
      return { installed: { ...i }, latestVersion: bp?.latestVersion ?? i.version, isOutdated };
    });
  }

  updateInstall(sandboxId: string, blueprintId: string, newConstraint: string): InstalledBlueprint | undefined {
    const key = `${sandboxId}:${blueprintId}`;
    const existing = this.installed.get(key);
    if (!existing) return undefined;
    const resolved = this.resolveVersion(blueprintId, newConstraint);
    if (!resolved) throw new Error(`No version satisfies "${newConstraint}"`);
    existing.version = resolved;
    existing.versionConstraint = newConstraint;
    existing.status = 'active';
    return { ...existing };
  }

  getStats(): MarketplaceStats {
    const byCategory: Record<string, number> = {};
    const byAuthor: Record<string, number> = {};
    let totalVersions = 0;
    let deprecatedCount = 0;
    for (const bp of this.blueprints.values()) {
      totalVersions += Object.keys(bp.versions).length;
      byCategory[bp.category] = (byCategory[bp.category] || 0) + 1;
      byAuthor[bp.author] = (byAuthor[bp.author] || 0) + 1;
      if (bp.deprecated) deprecatedCount++;
    }
    return {
      totalBlueprints: this.blueprints.size,
      totalVersions,
      totalInstalls: this.installed.size,
      byCategory,
      byAuthor,
      deprecatedCount,
    };
  }

  getHealth(): MarketplaceHealth {
    const totalBlueprints = this.blueprints.size;
    let totalVersions = 0;
    for (const bp of this.blueprints.values()) totalVersions += Object.keys(bp.versions).length;
    const avgVersionsPerBlueprint = totalBlueprints > 0 ? totalVersions / totalBlueprints : 0;
    const status: MarketplaceHealth['status'] =
      totalBlueprints === 0 ? 'degraded' : 'healthy';
    return { status, totalBlueprints, totalInstalls: this.installed.size, avgVersionsPerBlueprint, configOk: true };
  }

  exportData(): {
    blueprints: [string, Blueprint][];
    installed: [string, InstalledBlueprint][];
    config: BlueprintMarketplaceConfig;
  } {
    return {
      blueprints: Array.from(this.blueprints.entries()).map(([k, v]) => [k, { ...v }]),
      installed: Array.from(this.installed.entries()).map(([k, v]) => [k, { ...v }]),
      config: { ...this.config },
    };
  }

  importData(data: { blueprints?: [string, Blueprint][]; installed?: [string, InstalledBlueprint][] }): { blueprints: number; installed: number } {
    let bpCount = 0;
    if (data.blueprints) {
      for (const [k, v] of data.blueprints) {
        const parsed = BlueprintSchema.safeParse(v);
        if (parsed.success) { this.blueprints.set(k, parsed.data); bpCount++; }
      }
    }
    let instCount = 0;
    if (data.installed) {
      for (const [k, v] of data.installed) {
        const parsed = InstalledBlueprintSchema.safeParse(v);
        if (parsed.success) { this.installed.set(k, parsed.data); instCount++; }
      }
    }
    return { blueprints: bpCount, installed: instCount };
  }

  clear(): void {
    this.blueprints.clear();
    this.installed.clear();
  }
}

export const blueprintMarketplace = new BlueprintMarketplace();
