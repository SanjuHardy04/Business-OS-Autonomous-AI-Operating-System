import type { Tool, ToolDefinition, ToolCall, ToolResult } from './types';
import type { ToolPlanContext, ToolDescriptor } from '../tools/descriptor-types';
import { registerDescriptor, getDescriptor, getAllDescriptors, buildToolPlan, formatToolPlan, planAndFormat, getPlanHealth } from '../tools/descriptor';

export interface ToolRegistration {
  tool: Tool;
  category?: string;
  tags?: string[];
  registeredAt: string;
}

export class ToolRegistry {
  private tools = new Map<string, ToolRegistration>();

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
    if (!tool.name || typeof tool.name !== 'string') {
      throw new Error('Tool must have a valid string name');
    }
    if (typeof tool.execute !== 'function') {
      throw new Error(`Tool "${tool.name}" must have an execute function`);
    }
    this.tools.set(tool.name, {
      tool,
      category: options?.category,
      tags: options?.tags,
      registeredAt: new Date().toISOString(),
    });
    if (options?.descriptor) {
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

  get(name: string): Tool | undefined {
    return this.tools.get(name)?.tool;
  }

  getRegistration(name: string): ToolRegistration | undefined {
    return this.tools.get(name);
  }

  getDefinition(name: string): ToolDefinition | undefined {
    const tool = this.tools.get(name)?.tool;
    if (!tool) return undefined;
    return {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    };
  }

  getDefinitions(): ToolDefinition[] {
    const defs: ToolDefinition[] = [];
    for (const [, reg] of this.tools) {
      defs.push({
        name: reg.tool.name,
        description: reg.tool.description,
        parameters: reg.tool.parameters,
      });
    }
    return defs;
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    context?: { agentId: string },
  ): Promise<ToolResult> {
    const tool = this.tools.get(name)?.tool;
    const toolCallId = `tc_${crypto.randomUUID().slice(0, 8)}`;
    const startTime = Date.now();

    if (!tool) {
      return {
        toolCallId,
        name,
        result: null,
        error: `Unknown tool: "${name}". Available tools: ${this.list().map(t => t.name).join(', ') || '(none)'}`,
        duration: 0,
      };
    }

    try {
      const result = await tool.execute(args, context);
      return {
        toolCallId,
        name,
        result,
        duration: Date.now() - startTime,
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return {
        toolCallId,
        name,
        result: null,
        error: errMsg,
        duration: Date.now() - startTime,
      };
    }
  }

  list(): Tool[] {
    return Array.from(this.tools.values()).map(r => r.tool);
  }

  listWithMetadata(): ToolRegistration[] {
    return Array.from(this.tools.values());
  }

  remove(name: string): boolean {
    return this.tools.delete(name);
  }

  clear(): void {
    this.tools.clear();
  }

  get size(): number {
    return this.tools.size;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  names(): string[] {
    return Array.from(this.tools.keys());
  }

  filter(predicate: (tool: Tool) => boolean): Tool[] {
    const result: Tool[] = [];
    for (const [, reg] of this.tools) {
      if (predicate(reg.tool)) {
        result.push(reg.tool);
      }
    }
    return result;
  }

  filterByCategory(category: string): Tool[] {
    return this.filterByCategories([category]);
  }

  filterByCategories(categories: string[]): Tool[] {
    const set = new Set(categories);
    const result: Tool[] = [];
    for (const [, reg] of this.tools) {
      if (reg.category && set.has(reg.category)) {
        result.push(reg.tool);
      }
    }
    return result;
  }

  filterByTag(tag: string): Tool[] {
    return this.filterByTags([tag]);
  }

  filterByTags(tags: string[]): Tool[] {
    const set = new Set(tags);
    const result: Tool[] = [];
    for (const [, reg] of this.tools) {
      if (reg.tags && reg.tags.some(t => set.has(t))) {
        result.push(reg.tool);
      }
    }
    return result;
  }

  executeMany(
    calls: ToolCall[],
    context?: { agentId: string },
  ): Promise<ToolResult[]> {
    return Promise.all(calls.map(c => this.execute(c.name, c.args, context)));
  }

  buildToolSystemPrompt(): string {
    const defs = this.getDefinitions();
    if (defs.length === 0) return '';
    const lines = defs.map(d => {
      const params = d.parameters ? JSON.stringify(d.parameters, null, 2) : '{}';
      return `- ${d.name}: ${d.description}\n  Parameters: ${params}`;
    });
    return [
      '',
      '## Available Tools',
      'You have access to the following tools. When you need to call a tool, respond with exactly:',
      '',
      '```tool_call',
      '{"name": "<tool_name>", "arguments": {<params>}}',
      '```',
      '',
      'After the tool executes, its result will be injected as:',
      '',
      '```tool_result',
      '{"name": "<tool_name>", "result": <value>, "error": <error_or_null>}',
      '```',
      '',
      'You may call multiple tools in one response. Use the results to continue the conversation.',
      '',
      ...lines,
      '',
      'If no tool is needed, just respond normally.',
      'Do not fabricate tool results. Always wait for actual tool execution output.',
    ].join('\n');
  }

  toJSON(): Record<string, unknown> {
    const obj: Record<string, unknown> = {};
    for (const [name, reg] of this.tools) {
      obj[name] = {
        description: reg.tool.description,
        category: reg.category,
        tags: reg.tags,
        registeredAt: reg.registeredAt,
      };
    }
    return obj;
  }

  clone(): ToolRegistry {
    const cloned = new ToolRegistry();
    for (const [, reg] of this.tools) {
      cloned.register(reg.tool, { category: reg.category, tags: reg.tags });
    }
    return cloned;
  }

  merge(other: ToolRegistry, options?: { overwrite?: boolean }): this {
    for (const [, reg] of other.tools) {
      if (options?.overwrite || !this.tools.has(reg.tool.name)) {
        this.register(reg.tool, { category: reg.category, tags: reg.tags });
      }
    }
    return this;
  }

  getPlan(context: ToolPlanContext, maxTools?: number): ToolDescriptor[] {
    const descs = this.list().map(t => {
      return getDescriptor(t.name) ?? {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
        execute: t.execute,
      };
    });
    return buildToolPlan(descs, context, maxTools);
  }

  formatPlan(plan: ToolDescriptor[]): string {
    return formatToolPlan(plan);
  }

  planAndFormat(context: ToolPlanContext, maxTools?: number): string {
    const descs = this.list().map(t => {
      return getDescriptor(t.name) ?? {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
        execute: t.execute,
      };
    });
    return planAndFormat(descs, context, maxTools);
  }

  getPlanHealth(): { total: number; names: string[]; withRisk: number; withCost: number; withRoles: number } {
    return getPlanHealth();
  }
}
