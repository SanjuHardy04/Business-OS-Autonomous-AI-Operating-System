import type { Tool } from '../agents/types';
import type { ToolDescriptor, ToolPlanContext, ToolAvailability, RiskLevel } from './descriptor-types';
import { DESCRIPTOR_CONFIG_DEFAULTS } from './descriptor-types';

const descriptors = new Map<string, ToolDescriptor>();

export function clearDescriptors(): void {
  descriptors.clear();
}

export function registerDescriptor(
  tool: Tool,
  metadata?: {
    availability?: ToolAvailability;
    riskLevel?: RiskLevel;
    allowedRoles?: string[];
    requiresApproval?: boolean;
    estimatedCostPerCall?: number;
    averageDurationMs?: number;
    timeoutMs?: number;
    tags?: string[];
  },
): ToolDescriptor {
  const desc: ToolDescriptor = {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    execute: tool.execute,
    ...(metadata ?? {}),
  };
  descriptors.set(tool.name, desc);
  return desc;
}

export function registerDescriptorRaw(desc: ToolDescriptor): void {
  descriptors.set(desc.name, desc);
}

export function getDescriptor(name: string): ToolDescriptor | undefined {
  return descriptors.get(name);
}

export function getAllDescriptors(): ToolDescriptor[] {
  return Array.from(descriptors.values());
}

export function buildToolPlan(
  toolList: ToolDescriptor[],
  context: ToolPlanContext,
  maxTools: number = DESCRIPTOR_CONFIG_DEFAULTS.maxToolsPerPlan,
): ToolDescriptor[] {
  if (toolList.length === 0) return [];
  if (!context) return [];

  const filtered: ToolDescriptor[] = [];

  for (const desc of toolList) {
    if (filtered.length >= maxTools) break;

    if (desc.allowedRoles) {
      if (!desc.allowedRoles.includes(context.userRole)) continue;
    }

    if (desc.availability?.blockedEnvs && desc.availability.blockedEnvs.length > 0) {
      if (desc.availability.blockedEnvs.includes(context.environment)) continue;
    }

    if (context.sandbox === 'restricted' && (desc.riskLevel === 'critical' || desc.riskLevel === 'high' || desc.riskLevel === 'medium')) continue;
    if (context.sandbox === 'standard' && (desc.riskLevel === 'critical' || desc.riskLevel === 'high')) continue;

    if (desc.availability?.requires && desc.availability.requires.length > 0) {
      if (desc.availability.requires.length === 0) continue;
      const hasAll = desc.availability.requires.every(
        cap => context.availableCapabilities.includes(cap),
      );
      if (!hasAll) continue;
    }

    if (desc.requiresApproval && context.sandbox !== 'full') continue;

    filtered.push(desc);
  }

  return filtered;
}

export function formatToolPlan(plan: ToolDescriptor[]): string {
  if (plan.length === 0) return '';

  const lines = plan.map(d => {
    const params = d.parameters ? JSON.stringify(d.parameters, null, 2) : '{}';
    const costHint = d.estimatedCostPerCall != null
      ? ` [~$${d.estimatedCostPerCall.toFixed(4)}/call]`
      : '';
    const riskHint = d.riskLevel && d.riskLevel !== 'low'
      ? ` [risk: ${d.riskLevel}]`
      : '';
    return `- ${d.name}${costHint}${riskHint}: ${d.description}\n  Parameters: ${params}`;
  });

  return [
    '## Available Tools',
    ...lines,
    '',
    'To call a tool, respond with:',
    '```tool_call',
    '{"name": "<tool_name>", "arguments": {<params>}}',
    '```',
  ].join('\n');
}

export function planAndFormat(
  toolList: ToolDescriptor[],
  context: ToolPlanContext,
  maxTools?: number,
): string {
  const plan = buildToolPlan(toolList, context, maxTools);

  if (DESCRIPTOR_CONFIG_DEFAULTS.logFilteredTools) {
    const total = toolList.length;
    const visible = plan.length;
    if (visible < total) {
      console.log(
        `[Descriptor] Tool plan: ${visible}/${total} tools visible `
        + `(sandbox=${context.sandbox}, role=${context.userRole}, env=${context.environment})`,
      );
    }
  }

  return formatToolPlan(plan);
}

export function buildPromptFromRegistry(
  toolList: Tool[],
  context?: ToolPlanContext,
): string {
  if (!context) {
    return buildRawToolPrompt(toolList);
  }

  const descList: ToolDescriptor[] = [];
  const missing: string[] = [];

  for (const tool of toolList) {
    const existing = descriptors.get(tool.name);
    if (existing) {
      descList.push(existing);
    } else {
      missing.push(tool.name);
      descList.push({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        execute: tool.execute,
      });
    }
  }

  if (DESCRIPTOR_CONFIG_DEFAULTS.strictMode && missing.length > 0) {
    console.warn(
      `[Descriptor] ${missing.length} tool(s) without descriptor metadata: ${missing.join(', ')}. `
      + 'Register with registerDescriptor() for full metadata support.',
    );
  }

  return planAndFormat(descList, context);
}

function buildRawToolPrompt(tools: Tool[]): string {
  if (tools.length === 0) return '';
  const lines = tools.map(t => {
    const params = t.parameters ? JSON.stringify(t.parameters, null, 2) : '{}';
    return `- ${t.name}: ${t.description}\n  Parameters: ${params}`;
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

export function getPlanHealth(): { total: number; names: string[]; withRisk: number; withCost: number; withRoles: number } {
  const all = getAllDescriptors();
  return {
    total: all.length,
    names: all.map(d => d.name),
    withRisk: all.filter(d => d.riskLevel != null).length,
    withCost: all.filter(d => d.estimatedCostPerCall != null).length,
    withRoles: all.filter(d => d.allowedRoles != null && d.allowedRoles.length > 0).length,
  };
}

export function isToolAllowedInContext(toolName: string, context: ToolPlanContext): boolean {
  const desc = descriptors.get(toolName);
  if (!desc) return true;

  if (desc.allowedRoles && !desc.allowedRoles.includes(context.userRole)) return false;
  if (desc.availability?.blockedEnvs && desc.availability.blockedEnvs.length > 0) {
    if (desc.availability.blockedEnvs.includes(context.environment)) return false;
  }
  if (context.sandbox === 'restricted' && (desc.riskLevel === 'critical' || desc.riskLevel === 'high' || desc.riskLevel === 'medium')) return false;
  if (context.sandbox === 'standard' && (desc.riskLevel === 'critical' || desc.riskLevel === 'high')) return false;
  if (desc.availability?.requires && desc.availability.requires.length > 0) {
    const hasAll = desc.availability.requires.every(cap => context.availableCapabilities.includes(cap));
    if (!hasAll) return false;
  }
  if (desc.requiresApproval && context.sandbox !== 'full') return false;

  return true;
}

export function filterToolsByContext(toolNames: string[], context: ToolPlanContext): string[] {
  return toolNames.filter(n => isToolAllowedInContext(n, context));
}
