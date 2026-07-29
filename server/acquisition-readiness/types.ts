import { z } from 'zod';

export const SectionNameEnum = z.enum([
  'docs', 'sops', 'financials', 'dependencies',
  'security', 'audit', 'vendors', 'infrastructure',
]);
export type SectionName = z.infer<typeof SectionNameEnum>;

export const TrendDirectionEnum = z.enum(['up', 'down', 'stable']);
export type TrendDirection = z.infer<typeof TrendDirectionEnum>;

export const DocsSectionSchema = z.object({
  modules: z.array(z.object({
    name: z.string(),
    version: z.string(),
    routes: z.array(z.string()),
    exports: z.array(z.string()),
  })),
});
export type DocsSection = z.infer<typeof DocsSectionSchema>;

export const SopsSectionSchema = z.object({
  total: z.number().int().min(0),
  enabled: z.number().int().min(0),
  disabled: z.number().int().min(0),
  categories: z.array(z.string()),
  recentExecutions: z.number().int().min(0),
});
export type SopsSection = z.infer<typeof SopsSectionSchema>;

export const FinancialsSectionSchema = z.object({
  monthlyRevenue: z.number().min(0),
  ltvCac: z.number().min(0),
  grossMargin: z.number().min(0).max(100),
  profitabilityScore: z.number().min(0).max(100),
  trend: TrendDirectionEnum,
  costBreakdown: z.array(z.object({
    category: z.string(),
    amount: z.number().min(0),
  })),
});
export type FinancialsSection = z.infer<typeof FinancialsSectionSchema>;

export const DependenciesSectionSchema = z.object({
  npmPackages: z.array(z.object({
    name: z.string(),
    version: z.string(),
    type: z.enum(['dependencies', 'devDependencies']),
  })),
  internalModules: z.array(z.string()),
  externalServices: z.array(z.string()),
});
export type DependenciesSection = z.infer<typeof DependenciesSectionSchema>;

export const SecuritySectionSchema = z.object({
  backupHealth: z.object({
    status: z.string(),
    lastBackup: z.string().nullable(),
  }),
  encryptionEnabled: z.boolean(),
  policyCompliance: z.number().min(0).max(100),
  auditIntegrity: z.boolean(),
});
export type SecuritySection = z.infer<typeof SecuritySectionSchema>;

export const AuditSectionSchema = z.object({
  totalEntries: z.number().int().min(0),
  entryTypes: z.record(z.string(), z.number().int().min(0)),
  integrityVerified: z.boolean(),
});
export type AuditSection = z.infer<typeof AuditSectionSchema>;

export const VendorsSectionSchema = z.object({
  providers: z.array(z.object({
    name: z.string(),
    pricingModel: z.string(),
    uptimePct: z.number().min(0).max(100),
    totalSpend: z.number().min(0),
  })),
});
export type VendorsSection = z.infer<typeof VendorsSectionSchema>;

export const InfrastructureSectionSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  uptime: z.number().min(0),
  subsystems: z.array(z.object({
    name: z.string(),
    status: z.string(),
  })),
  circuitBreakers: z.array(z.object({
    name: z.string(),
    state: z.string(),
  })),
});
export type InfrastructureSection = z.infer<typeof InfrastructureSectionSchema>;

export const ReadinessSectionSchema = z.object({
  name: SectionNameEnum,
  label: z.string(),
  data: z.unknown(),
  available: z.boolean(),
  collectedAt: z.string(),
  error: z.string().nullable(),
});
export type ReadinessSection = z.infer<typeof ReadinessSectionSchema>;

export const ReadinessPackageSchema = z.object({
  id: z.string().uuid(),
  generatedAt: z.string(),
  totalSections: z.literal(8),
  availableSections: z.number().int().min(0).max(8),
  sections: z.record(z.string(), ReadinessSectionSchema),
  summary: z.object({
    totalSops: z.number().int().min(0),
    monthlyRevenue: z.number().min(0),
    totalVendors: z.number().int().min(0),
    totalDependencies: z.number().int().min(0),
    auditEntries: z.number().int().min(0),
    systemUptime: z.number().min(0),
  }),
});
export type ReadinessPackage = z.infer<typeof ReadinessPackageSchema>;

export const HealthResponseSchema = z.object({
  initialized: z.boolean(),
  lastGeneration: z.string().nullable(),
  availableCollectors: z.array(z.string()),
  uptime: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ArpConfigSchema = z.object({
  dataDir: z.string().optional(),
  collectionTimeoutMs: z.number().int().min(100).max(30000).default(5000),
});
export type ArpConfig = z.infer<typeof ArpConfigSchema>;

export const DEFAULT_ARP_CONFIG: ArpConfig = {
  collectionTimeoutMs: 5000,
};

export function generatePackageId(): string {
  return crypto.randomUUID();
}
