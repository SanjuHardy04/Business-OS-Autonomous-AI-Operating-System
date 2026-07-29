import type {
  ReadinessPackage, ReadinessSection, HealthResponse,
  DocsSection, SopsSection, FinancialsSection, DependenciesSection,
  SecuritySection, AuditSection, VendorsSection, InfrastructureSection, SectionName,
} from './types';
import { generatePackageId } from './types';
import * as defaultCollectors from './collectors';

const ARP_START_TIME = Date.now();

export type CollectorMap = {
  collectDocs: () => Promise<DocsSection>;
  collectSops: () => Promise<SopsSection | null>;
  collectFinancials: () => Promise<FinancialsSection | null>;
  collectDependencies: () => Promise<DependenciesSection>;
  collectSecurity: () => Promise<SecuritySection | null>;
  collectAudit: () => Promise<AuditSection | null>;
  collectVendors: () => Promise<VendorsSection | null>;
  collectInfrastructure: () => Promise<InfrastructureSection>;
};

const SECTION_LABELS: Record<SectionName, string> = {
  docs: 'System Documentation & Module Inventory',
  sops: 'Standard Operating Procedures',
  financials: 'Financial Metrics & Unit Economics',
  dependencies: 'Dependency Map',
  security: 'Security & Backup Status',
  audit: 'Audit Trail',
  vendors: 'Vendor & Provider Registry',
  infrastructure: 'Infrastructure & Health',
};

export class AcquisitionReadinessEngine {
  private collectors: CollectorMap;
  private lastGeneration: string | null = null;

  constructor(deps?: { collectors?: CollectorMap }) {
    this.collectors = deps?.collectors ?? {
      collectDocs: defaultCollectors.collectDocs,
      collectSops: defaultCollectors.collectSops,
      collectFinancials: defaultCollectors.collectFinancials,
      collectDependencies: defaultCollectors.collectDependencies,
      collectSecurity: defaultCollectors.collectSecurity,
      collectAudit: defaultCollectors.collectAudit,
      collectVendors: defaultCollectors.collectVendors,
      collectInfrastructure: defaultCollectors.collectInfrastructure,
    };
  }

  async init(): Promise<void> {
  }

  async shutdown(): Promise<void> {
    this.lastGeneration = null;
  }

  async generateReadinessPackage(): Promise<ReadinessPackage> {
    const now = new Date().toISOString();
    const results = await Promise.allSettled([
      this.collectors.collectDocs(),
      this.collectors.collectSops(),
      this.collectors.collectFinancials(),
      this.collectors.collectDependencies(),
      this.collectors.collectSecurity(),
      this.collectors.collectAudit(),
      this.collectors.collectVendors(),
      this.collectors.collectInfrastructure(),
    ]);

    const sectionNames: SectionName[] = ['docs', 'sops', 'financials', 'dependencies', 'security', 'audit', 'vendors', 'infrastructure'];
    const sections: Record<string, ReadinessSection> = {};
    let availableSections = 0;

    for (let i = 0; i < results.length; i++) {
      const name = sectionNames[i];
      const result = results[i];
      if (result.status === 'fulfilled' && result.value !== null) {
        sections[name] = {
          name,
          label: SECTION_LABELS[name],
          data: result.value,
          available: true,
          collectedAt: now,
          error: null,
        };
        availableSections++;
      } else {
        const error = result.status === 'rejected'
          ? (result.reason instanceof Error ? result.reason.message : String(result.reason))
          : 'Source system unavailable';
        sections[name] = {
          name,
          label: SECTION_LABELS[name],
          data: getDefaultSectionData(name),
          available: false,
          collectedAt: now,
          error,
        };
      }
    }

    this.lastGeneration = now;

    const sopsSection = sections['sops'].data as SopsSection | null;
    const financialsSection = sections['financials'].data as FinancialsSection | null;
    const vendorsSection = sections['vendors'].data as VendorsSection | null;
    const depsSection = sections['dependencies'].data as DependenciesSection | null;
    const auditSection = sections['audit'].data as AuditSection | null;
    const infraSection = sections['infrastructure'].data as InfrastructureSection | null;

    return {
      id: generatePackageId(),
      generatedAt: now,
      totalSections: 8,
      availableSections,
      sections,
      summary: {
        totalSops: sopsSection?.total ?? 0,
        monthlyRevenue: financialsSection?.monthlyRevenue ?? 0,
        totalVendors: vendorsSection?.providers.length ?? 0,
        totalDependencies: depsSection?.npmPackages.length ?? 0,
        auditEntries: auditSection?.totalEntries ?? 0,
        systemUptime: infraSection?.uptime ?? 0,
      },
    };
  }

  async getSection(name: SectionName): Promise<ReadinessSection | null> {
    const pkg = await this.generateReadinessPackage();
    return pkg.sections[name] ?? null;
  }

  async exportAsMarkdown(): Promise<string> {
    const pkg = await this.generateReadinessPackage();
    const lines: string[] = [];
    lines.push('# Acquisition Readiness Package');
    lines.push('');
    lines.push(`**Generated:** ${pkg.generatedAt}`);
    lines.push(`**ID:** ${pkg.id}`);
    lines.push(`**Available Sections:** ${pkg.availableSections}/${pkg.totalSections}`);
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('## Summary');
    lines.push('');
    lines.push(`| Metric | Value |`);
    lines.push(`|--------|-------|`);
    lines.push(`| Total SOPs | ${pkg.summary.totalSops} |`);
    lines.push(`| Monthly Revenue | ${formatCurrency(pkg.summary.monthlyRevenue)} |`);
    lines.push(`| Total Vendors | ${pkg.summary.totalVendors} |`);
    lines.push(`| Total Dependencies | ${pkg.summary.totalDependencies} |`);
    lines.push(`| Audit Entries | ${pkg.summary.auditEntries} |`);
    lines.push(`| System Uptime | ${formatDuration(pkg.summary.systemUptime)} |`);
    lines.push('');
    lines.push('---');
    lines.push('');
    for (const [name, section] of Object.entries(pkg.sections)) {
      lines.push(`## ${section.label}`);
      lines.push('');
      lines.push(`**Status:** ${section.available ? 'Available' : 'Unavailable'}`);
      lines.push(`**Collected:** ${section.collectedAt}`);
      if (section.error) lines.push(`**Error:** ${section.error}`);
      lines.push('');
      if (section.available) {
        lines.push('```json');
        lines.push(JSON.stringify(section.data, null, 2));
        lines.push('```');
      } else {
        lines.push('_No data available._');
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  getHealth(): HealthResponse {
    const uptimeMs = Date.now() - ARP_START_TIME;
    const seconds = Math.floor(uptimeMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours % 24 > 0) parts.push(`${hours % 24}h`);
    if (minutes % 60 > 0) parts.push(`${minutes % 60}m`);
    if (seconds % 60 > 0 || parts.length === 0) parts.push(`${seconds % 60}s`);
    return {
      initialized: true,
      lastGeneration: this.lastGeneration,
      availableCollectors: Object.keys(SECTION_LABELS),
      uptime: parts.join(' '),
    };
  }
}

function getDefaultSectionData(name: SectionName): unknown {
  switch (name) {
    case 'docs': return { modules: [] };
    case 'sops': return { total: 0, enabled: 0, disabled: 0, categories: [], recentExecutions: 0 };
    case 'financials': return { monthlyRevenue: 0, ltvCac: 0, grossMargin: 0, profitabilityScore: 0, trend: 'stable', costBreakdown: [] };
    case 'dependencies': return { npmPackages: [], internalModules: [], externalServices: [] };
    case 'security': return { backupHealth: { status: 'unknown', lastBackup: null }, encryptionEnabled: false, policyCompliance: 0, auditIntegrity: false };
    case 'audit': return { totalEntries: 0, entryTypes: {}, integrityVerified: false };
    case 'vendors': return { providers: [] };
    case 'infrastructure': return { status: 'healthy', uptime: 0, subsystems: [], circuitBreakers: [] };
  }
}

function formatCurrency(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(' ');
}
