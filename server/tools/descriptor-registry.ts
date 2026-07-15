import { ToolRegistry } from '../agents/tool-registry';
import type { Tool } from '../agents/types';
import type { ToolPlanContext, ToolDescriptor } from './descriptor-types';
import { registerDescriptor, buildToolPlan, formatToolPlan, planAndFormat, getAllDescriptors, clearDescriptors, getPlanHealth } from './descriptor';

export interface RegistryConfig {
  autoRegisterDescriptors?: boolean;
  strictMode?: boolean;
}

export class DescriptorRegistry {
  public readonly toolRegistry: ToolRegistry;
  private cfg: Required<RegistryConfig>;

  constructor(toolRegistry?: ToolRegistry, config?: RegistryConfig) {
    this.toolRegistry = toolRegistry ?? new ToolRegistry();
    this.cfg = {
      autoRegisterDescriptors: config?.autoRegisterDescriptors ?? true,
      strictMode: config?.strictMode ?? true,
    };
  }

  register(tool: Tool, options?: {
    category?: string;
    tags?: string[];
    descriptor?: {
      riskLevel?: 'low' | 'medium' | 'high' | 'critical';
      allowedRoles?: string[];
      requiresApproval?: boolean;
      estimatedCostPerCall?: number;
      averageDurationMs?: number;
      timeoutMs?: number;
      availability?: { requires?: string[]; blockedEnvs?: ('development' | 'staging' | 'production')[]; category?: string };
    };
  }): this {
    this.toolRegistry.register(tool, options);
    if (this.cfg.autoRegisterDescriptors && options?.descriptor) {
      registerDescriptor(tool, options.descriptor);
    }
    return this;
  }

  registerMany(tools: Tool[], options?: {
    category?: string;
    tags?: string[];
    descriptor?: {
      riskLevel?: 'low' | 'medium' | 'high' | 'critical';
      allowedRoles?: string[];
      requiresApproval?: boolean;
      estimatedCostPerCall?: number;
      averageDurationMs?: number;
      timeoutMs?: number;
      availability?: { requires?: string[]; blockedEnvs?: ('development' | 'staging' | 'production')[]; category?: string };
    };
  }): this {
    for (const tool of tools) {
      this.register(tool, options);
    }
    return this;
  }

  getPlan(context: ToolPlanContext, maxTools?: number): ToolDescriptor[] {
    return buildToolPlan(getAllDescriptors(), context, maxTools);
  }

  formatPlan(plan: ToolDescriptor[]): string {
    return formatToolPlan(plan);
  }

  planAndFormat(context: ToolPlanContext, maxTools?: number): string {
    return planAndFormat(getAllDescriptors(), context, maxTools);
  }

  health(): { total: number; names: string[]; withRisk: number; withCost: number; withRoles: number } {
    return getPlanHealth();
  }

  clear(): void {
    this.toolRegistry.clear();
    clearDescriptors();
  }

  get availableTools(): number {
    return this.toolRegistry.size;
  }

  get registeredDescriptors(): number {
    return getAllDescriptors().length;
  }
}
