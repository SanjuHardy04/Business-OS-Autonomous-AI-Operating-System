import { describe, it, expect, mock } from 'bun:test';
import { AcquisitionReadinessEngine, type CollectorMap } from '../engine';
import { SectionNameEnum } from '../types';

function createMockCollectors(overrides?: Partial<CollectorMap>): CollectorMap {
  return {
    collectDocs: mock(() => Promise.resolve({ modules: [{ name: 'acquisition', version: '1.0.0', routes: ['/api/acquisition'], exports: ['default'] }] })),
    collectSops: mock(() => Promise.resolve({ total: 5, enabled: 3, disabled: 2, categories: ['ops', 'finance'], recentExecutions: 12 })),
    collectFinancials: mock(() => Promise.resolve({ monthlyRevenue: 50000, ltvCac: 3.5, grossMargin: 65, profitabilityScore: 78, trend: 'up', costBreakdown: [{ category: 'AI Cost', amount: 5000 }] })),
    collectDependencies: mock(() => Promise.resolve({ npmPackages: [{ name: 'hono', version: '4.7.0', type: 'dependencies' }], internalModules: ['routes', 'acquisition'], externalServices: ['Supabase'] })),
    collectSecurity: mock(() => Promise.resolve({ backupHealth: { status: 'healthy', lastBackup: '2026-01-01T00:00:00Z' }, encryptionEnabled: true, policyCompliance: 100, auditIntegrity: true })),
    collectAudit: mock(() => Promise.resolve({ totalEntries: 1500, entryTypes: { tool_call: 1000, error: 500 }, integrityVerified: true })),
    collectVendors: mock(() => Promise.resolve({ providers: [{ name: 'claude-sonnet', pricingModel: 'per-token', uptimePct: 99.9, totalSpend: 250.50 }] })),
    collectInfrastructure: mock(() => Promise.resolve({ status: 'healthy', uptime: 86400, subsystems: [{ name: 'memory', status: 'healthy' }], circuitBreakers: [] })),
    ...overrides,
  };
}

describe('AcquisitionReadinessEngine', () => {
  describe('generateReadinessPackage', () => {
    it('generates a full package with all 8 sections when all collectors succeed', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const pkg = await engine.generateReadinessPackage();
      expect(pkg.totalSections).toBe(8);
      expect(pkg.availableSections).toBe(8);
      expect(pkg.id).toBeDefined();
      expect(pkg.generatedAt).toBeDefined();
      expect(pkg.sections['docs'].available).toBe(true);
      expect(pkg.sections['sops'].available).toBe(true);
      expect(pkg.sections['financials'].available).toBe(true);
      expect(pkg.sections['dependencies'].available).toBe(true);
      expect(pkg.sections['security'].available).toBe(true);
      expect(pkg.sections['audit'].available).toBe(true);
      expect(pkg.sections['vendors'].available).toBe(true);
      expect(pkg.sections['infrastructure'].available).toBe(true);
    });

    it('includes correct summary data', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const pkg = await engine.generateReadinessPackage();
      expect(pkg.summary.totalSops).toBe(5);
      expect(pkg.summary.monthlyRevenue).toBe(50000);
      expect(pkg.summary.totalVendors).toBe(1);
      expect(pkg.summary.totalDependencies).toBe(1);
      expect(pkg.summary.auditEntries).toBe(1500);
      expect(pkg.summary.systemUptime).toBe(86400);
    });

    it('gracefully degrades when all collectors fail', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          collectDocs: mock(() => Promise.reject(new Error('DB down'))),
          collectSops: mock(() => Promise.reject(new Error('SOP store unavailable'))),
          collectFinancials: mock(() => Promise.reject(new Error('UE not initialized'))),
          collectDependencies: mock(() => Promise.reject(new Error('no package.json'))),
          collectSecurity: mock(() => Promise.reject(new Error('backup service down'))),
          collectAudit: mock(() => Promise.reject(new Error('audit trail not found'))),
          collectVendors: mock(() => Promise.reject(new Error('cost tracker unavailable'))),
          collectInfrastructure: mock(() => Promise.reject(new Error('health check failed'))),
        },
      });
      const pkg = await engine.generateReadinessPackage();
      expect(pkg.totalSections).toBe(8);
      expect(pkg.availableSections).toBe(0);
      for (const name of ['docs', 'sops', 'financials', 'dependencies', 'security', 'audit', 'vendors', 'infrastructure']) {
        expect(pkg.sections[name].available).toBe(false);
        expect(pkg.sections[name].error).toBeTruthy();
      }
    });

    it('handles partial failure — some collectors fail, others return data', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectFinancials: mock(() => Promise.reject(new Error('UE not initialized'))),
          collectAudit: mock(() => Promise.reject(new Error('audit trail not found'))),
        },
      });
      const pkg = await engine.generateReadinessPackage();
      expect(pkg.totalSections).toBe(8);
      expect(pkg.availableSections).toBe(6);
      expect(pkg.sections['docs'].available).toBe(true);
      expect(pkg.sections['financials'].available).toBe(false);
      expect(pkg.sections['audit'].available).toBe(false);
      expect(pkg.sections['sops'].available).toBe(true);
    });

    it('handles collectors that return null (unavailable source)', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectFinancials: mock(() => Promise.resolve(null)),
          collectAudit: mock(() => Promise.resolve(null)),
        },
      });
      const pkg = await engine.generateReadinessPackage();
      expect(pkg.availableSections).toBe(6);
      expect(pkg.sections['financials'].available).toBe(false);
      expect(pkg.sections['financials'].error).toBe('Source system unavailable');
      expect(pkg.sections['audit'].available).toBe(false);
    });

    it('runs collectors in parallel', async () => {
      let concurrent = 0;
      let maxConcurrent = 0;
      const slowDocs = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ modules: [] }); }, 50); }));
      const slowSops = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ total: 0, enabled: 0, disabled: 0, categories: [], recentExecutions: 0 }); }, 50); }));
      const slowFin = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ monthlyRevenue: 0, ltvCac: 0, grossMargin: 0, profitabilityScore: 0, trend: 'stable', costBreakdown: [] }); }, 50); }));
      const slowDeps = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ npmPackages: [], internalModules: [], externalServices: [] }); }, 50); }));
      const slowSec = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ backupHealth: { status: 'healthy', lastBackup: null }, encryptionEnabled: true, policyCompliance: 100, auditIntegrity: true }); }, 50); }));
      const slowAudit = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ totalEntries: 0, entryTypes: {}, integrityVerified: true }); }, 50); }));
      const slowVendors = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ providers: [] }); }, 50); }));
      const slowInfra = mock(() => new Promise(resolve => { concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent); setTimeout(() => { concurrent--; resolve({ status: 'healthy', uptime: 0, subsystems: [], circuitBreakers: [] }); }, 50); }));
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          collectDocs: slowDocs,
          collectSops: slowSops,
          collectFinancials: slowFin,
          collectDependencies: slowDeps,
          collectSecurity: slowSec,
          collectAudit: slowAudit,
          collectVendors: slowVendors,
          collectInfrastructure: slowInfra,
        },
      });
      await engine.generateReadinessPackage();
      expect(maxConcurrent).toBeGreaterThan(1);
    });
  });

  describe('getSection', () => {
    it('returns a single section by name', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const section = await engine.getSection('sops');
      expect(section).not.toBeNull();
      expect(section!.name).toBe('sops');
      expect(section!.available).toBe(true);
      expect((section!.data as any).total).toBe(5);
    });

    it('returns section with error when collector fails', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectSops: mock(() => Promise.reject(new Error('SOP store down'))),
        },
      });
      const section = await engine.getSection('sops');
      expect(section).not.toBeNull();
      expect(section!.available).toBe(false);
      expect(section!.error).toContain('SOP store down');
    });
  });

  describe('getHealth', () => {
    it('returns health status', () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const health = engine.getHealth();
      expect(health.initialized).toBe(true);
      expect(health.availableCollectors).toHaveLength(8);
      expect(health.availableCollectors).toContain('docs');
      expect(health.uptime).toBeDefined();
    });

    it('lastGeneration is null before first generation', () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const health = engine.getHealth();
      expect(health.lastGeneration).toBeNull();
    });

    it('lastGeneration is set after generating package', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      await engine.generateReadinessPackage();
      const health = engine.getHealth();
      expect(health.lastGeneration).toBeDefined();
    });
  });

  describe('exportAsMarkdown', () => {
    it('produces a markdown string with all sections', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const md = await engine.exportAsMarkdown();
      expect(md).toContain('# Acquisition Readiness Package');
      expect(md).toContain('System Documentation');
      expect(md).toContain('Standard Operating Procedures');
      expect(md).toContain('Financial Metrics');
      expect(md).toContain('Dependency Map');
      expect(md).toContain('Security & Backup');
      expect(md).toContain('Audit Trail');
      expect(md).toContain('Vendor');
      expect(md).toContain('Infrastructure');
    });

    it('handles unavailable sections gracefully in markdown', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectSops: mock(() => Promise.reject(new Error('unavailable'))),
          collectFinancials: mock(() => Promise.reject(new Error('unavailable'))),
        },
      });
      const md = await engine.exportAsMarkdown();
      expect(md).toContain('No data available');
    });
  });

  describe('shutdown', () => {
    it('clears lastGeneration on shutdown', () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      engine.shutdown();
      const health = engine.getHealth();
      expect(health.lastGeneration).toBeNull();
    });
  });

  describe('SectionNameEnum', () => {
    it('validates all 8 section names', () => {
      const valid = ['docs', 'sops', 'financials', 'dependencies', 'security', 'audit', 'vendors', 'infrastructure'];
      for (const name of valid) {
        expect(SectionNameEnum.safeParse(name).success).toBe(true);
      }
    });

    it('rejects invalid section names', () => {
      expect(SectionNameEnum.safeParse('invalid').success).toBe(false);
      expect(SectionNameEnum.safeParse('').success).toBe(false);
    });
  });

  describe('collector data shapes', () => {
    it('docs section has correct shape', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const { sections } = await engine.generateReadinessPackage();
      const docs = sections['docs'].data as any;
      expect(Array.isArray(docs.modules)).toBe(true);
      expect(docs.modules[0]).toHaveProperty('name');
      expect(docs.modules[0]).toHaveProperty('version');
      expect(docs.modules[0]).toHaveProperty('routes');
      expect(docs.modules[0]).toHaveProperty('exports');
    });

    it('sops section has correct shape', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const { sections } = await engine.generateReadinessPackage();
      const sops = sections['sops'].data as any;
      expect(typeof sops.total).toBe('number');
      expect(typeof sops.enabled).toBe('number');
      expect(Array.isArray(sops.categories)).toBe(true);
    });

    it('infrastructure section has correct shape', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      const { sections } = await engine.generateReadinessPackage();
      const infra = sections['infrastructure'].data as any;
      expect(['healthy', 'degraded', 'unhealthy']).toContain(infra.status);
      expect(typeof infra.uptime).toBe('number');
      expect(Array.isArray(infra.subsystems)).toBe(true);
    });
  });

  describe('init and shutdown lifecycle', () => {
    it('init creates engine successfully', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      await engine.init();
      const health = engine.getHealth();
      expect(health.initialized).toBe(true);
    });

    it('shutdown clears state', async () => {
      const engine = new AcquisitionReadinessEngine({ collectors: createMockCollectors() });
      await engine.generateReadinessPackage();
      await engine.shutdown();
      const health = engine.getHealth();
      expect(health.lastGeneration).toBeNull();
    });
  });

  describe('empty state', () => {
    it('handles empty docs gracefully', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectDocs: mock(() => Promise.resolve({ modules: [] })),
        },
      });
      const { sections } = await engine.generateReadinessPackage();
      expect(sections['docs'].available).toBe(true);
      expect((sections['docs'].data as any).modules).toHaveLength(0);
    });

    it('handles zero vendors', async () => {
      const engine = new AcquisitionReadinessEngine({
        collectors: {
          ...createMockCollectors(),
          collectVendors: mock(() => Promise.resolve({ providers: [] })),
        },
      });
      const { sections } = await engine.generateReadinessPackage();
      expect(sections['vendors'].available).toBe(true);
      expect((sections['vendors'].data as any).providers).toHaveLength(0);
    });
  });
});
