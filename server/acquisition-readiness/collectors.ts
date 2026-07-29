import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DocsSection, SopsSection, FinancialsSection, DependenciesSection,
  SecuritySection, AuditSection, VendorsSection, InfrastructureSection,
} from './types';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = join(__dirname, '..');
const PROJECT_ROOT = join(SERVER_ROOT, '..');

export async function collectDocs(): Promise<DocsSection> {
  try {
    const routesDir = join(SERVER_ROOT, 'routes');
    if (!existsSync(routesDir)) return { modules: [] };
    const files = await readdir(routesDir);
    const tsFiles = files.filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    const modules = tsFiles.map(f => ({
      name: f.replace(/\.ts$/, ''),
      version: '1.0.0',
      routes: [`/api/${f.replace(/\.ts$/, '').replace(/-routes?$/, '')}`],
      exports: ['default'],
    }));
    const pkg = await readPackageJson();
    return { modules: modules.map(m => ({ ...m, version: pkg?.version ?? '1.0.0' })) };
  } catch {
    return { modules: [] };
  }
}

export async function collectSops(): Promise<SopsSection | null> {
  try {
    const { getAllSops, getAllExecutions } = await import('../sop/store');
    const sops = getAllSops();
    const execs = getAllExecutions();
    const categories = [...new Set(sops.map(s => s.departmentId).filter(Boolean))];
    return {
      total: sops.length,
      enabled: sops.filter(s => s.enabled).length,
      disabled: sops.filter(s => !s.enabled).length,
      categories,
      recentExecutions: execs.length,
    };
  } catch {
    return null;
  }
}

export async function collectFinancials(): Promise<FinancialsSection | null> {
  try {
    const { getUnitEconomicsEngine } = await import('../unit-economics');
    const engine = getUnitEconomicsEngine();
    const stats = await engine.getStats();
    if (!stats || stats.totalSnapshots === 0) {
      return {
        monthlyRevenue: 0,
        ltvCac: 0,
        grossMargin: 0,
        profitabilityScore: 0,
        trend: 'stable',
        costBreakdown: [],
      };
    }
    const revenue = stats.metrics['revenue'];
    const ltv = stats.metrics['ltv'];
    const cac = stats.metrics['cac'];
    const grossMargin = stats.metrics['grossMargin'];
    const revenuePerUser = stats.metrics['revenuePerUser'];
    const aiCostPerCust = stats.metrics['aiCostPerCustomer'];
    const supportCost = stats.metrics['supportCost'];
    const monthlyRevenue = revenue?.latest ?? 0;
    const latestLtv = ltv?.latest ?? 0;
    const latestCac = cac?.latest ?? 1;
    const ltvCac = latestCac > 0 ? latestLtv / latestCac : 0;
    const gm = grossMargin?.latest ?? 0;
    let trend: 'up' | 'down' | 'stable' = 'stable';
    if (revenue && revenue.latest > (stats.metrics['revenue']?.avg ?? 0)) trend = 'up';
    else if (revenue && revenue.latest < (stats.metrics['revenue']?.avg ?? 0)) trend = 'down';
    const costBreakdown = [
      { category: 'AI Cost per Customer', amount: aiCostPerCust?.latest ?? 0 },
      { category: 'Support Cost', amount: supportCost?.latest ?? 0 },
      { category: 'Revenue per User', amount: revenuePerUser?.latest ?? 0 },
    ].filter(c => c.amount > 0);
    return {
      monthlyRevenue,
      ltvCac: parseFloat(ltvCac.toFixed(2)),
      grossMargin: gm,
      profitabilityScore: stats.profitabilityScore ?? 0,
      trend,
      costBreakdown,
    };
  } catch {
    return null;
  }
}

export async function collectDependencies(): Promise<DependenciesSection> {
  try {
    const pkg = await readPackageJson();
    const npmPackages: DependenciesSection['npmPackages'] = [];
    if (pkg) {
      for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
        npmPackages.push({ name, version: String(version).replace('^', ''), type: 'dependencies' });
      }
      for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
        npmPackages.push({ name, version: String(version).replace('^', ''), type: 'devDependencies' });
      }
    }
    let internalModules: string[] = [];
    try {
      if (existsSync(SERVER_ROOT)) {
        const entries = await readdir(SERVER_ROOT, { withFileTypes: true });
        internalModules = entries
          .filter(e => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.'))
          .map(e => e.name);
      }
    } catch {
      internalModules = [];
    }
    const externalServices = [
      ...(pkg?.dependencies?.['@supabase/supabase-js'] ? ['Supabase'] : []),
      ...(process.env.OPENAI_API_KEY ? ['OpenAI'] : []),
      'Local Storage (filesystem)',
    ];
    return { npmPackages, internalModules, externalServices };
  } catch {
    const npmPackages: DependenciesSection['npmPackages'] = [];
    return { npmPackages: [], internalModules: [], externalServices: ['Local Storage (filesystem)'] };
  }
}

export async function collectSecurity(): Promise<SecuritySection | null> {
  try {
    const { getBackupHealth } = await import('../backup');
    const backupHealth = getBackupHealth();
    const { listBackups } = await import('../backup');
    const backups = listBackups();
    return {
      backupHealth: {
        status: backupHealth.healthy ? 'healthy' : 'no_backups',
        lastBackup: backupHealth.lastBackup,
      },
      encryptionEnabled: backupHealth.encrypted,
      policyCompliance: backupHealth.healthy ? 100 : 0,
      auditIntegrity: backupHealth.healthy,
    };
  } catch {
    return null;
  }
}

export async function collectAudit(): Promise<AuditSection | null> {
  try {
    const { AuditTrail } = await import('../agents/security/audit-trail');
    const trail = new AuditTrail();
    const stats = trail.getStats();
    const integrity = trail.verifyIntegrity();
    return {
      totalEntries: stats.total,
      entryTypes: stats.byType,
      integrityVerified: integrity.valid,
    };
  } catch {
    return null;
  }
}

export async function collectVendors(): Promise<VendorsSection | null> {
  try {
    const { ModelCostTracker } = await import('../agents/routing/cost-tracker');
    const tracker = new ModelCostTracker();
    const summary = tracker.getSummary();
    const providers = Object.entries(summary.byModel).map(([model, data]) => ({
      name: model,
      pricingModel: 'per-token',
      uptimePct: 100,
      totalSpend: parseFloat(data.cost.toFixed(4)),
    }));
    return { providers };
  } catch {
    return null;
  }
}

export async function collectInfrastructure(): Promise<InfrastructureSection> {
  try {
    const { checkAllSubsystems, getCircuitBreakerStatus } = await import('../observability/health');
    const health = await checkAllSubsystems();
    const cbStatus = getCircuitBreakerStatus();
    const uptimeSeconds = parseDurationToSeconds(health.uptime);
    return {
      status: health.status === 'healthy' ? 'healthy' : health.status === 'down' ? 'unhealthy' : 'degraded',
      uptime: uptimeSeconds,
      subsystems: Object.entries(health.subsystems).map(([name, s]) => ({
        name,
        status: s.status,
      })),
      circuitBreakers: Object.entries(cbStatus.states).map(([name, s]) => ({
        name,
        state: s.cooldownRemainingMs > 0 ? 'open' : 'closed',
      })),
    };
  } catch {
    return {
      status: 'healthy',
      uptime: 0,
      subsystems: [],
      circuitBreakers: [],
    };
  }
}

async function readPackageJson(): Promise<{ version?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | null> {
  try {
    const pkgPath = join(PROJECT_ROOT, 'package.json');
    const content = await readFile(pkgPath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function parseDurationToSeconds(duration: string): number {
  const parts = duration.match(/(\d+)d|\s*(\d+)h|\s*(\d+)m|\s*(\d+)s/g);
  if (!parts) return 0;
  let total = 0;
  for (const p of parts) {
    if (p.includes('d')) total += parseInt(p, 10) * 86400;
    else if (p.includes('h')) total += parseInt(p, 10) * 3600;
    else if (p.includes('m')) total += parseInt(p, 10) * 60;
    else if (p.includes('s')) total += parseInt(p, 10);
  }
  return total;
}
