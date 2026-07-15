import { describe, test, expect, beforeEach } from 'bun:test';
import {
  clearDescriptors,
  registerDescriptor,
  registerDescriptorRaw,
  getDescriptor,
  getAllDescriptors,
  buildToolPlan,
  formatToolPlan,
  planAndFormat,
  buildPromptFromRegistry,
  getPlanHealth,
} from '../descriptor';
import type { ToolPlanContext, ToolDescriptor } from '../descriptor-types';
import type { Tool } from '../../agents/types';

function makeTool(name: string): Tool {
  return {
    name,
    description: `Tool: ${name}`,
    parameters: { type: 'object', properties: {} },
    execute: async () => ({ done: true }),
  };
}

const viewerContext: ToolPlanContext = {
  sandbox: 'restricted',
  userRole: 'viewer',
  environment: 'development',
  agentId: 'test-agent',
  availableCapabilities: ['network'],
};

const adminContext: ToolPlanContext = {
  sandbox: 'full',
  userRole: 'admin',
  environment: 'development',
  agentId: 'admin-agent',
  availableCapabilities: ['network', 'filesystem', 'database', 'admin'],
};

const emptyContext: ToolPlanContext = {
  sandbox: 'restricted',
  userRole: 'viewer',
  environment: 'development',
  agentId: 'empty-agent',
  availableCapabilities: [],
};

describe('Tool Descriptor System — Best-case scenarios', () => {
  beforeEach(() => {
    clearDescriptors();
  });

  test('Role-exact filtering — admin sees all tools, viewer sees only safe ones', () => {
    const searchTool = registerDescriptor(makeTool('search_web'), {
      riskLevel: 'low',
      tags: ['search'],
    });

    const deleteTool = registerDescriptor(makeTool('delete_database'), {
      riskLevel: 'critical',
      allowedRoles: ['admin'],
      requiresApproval: true,
    });

    const adminPlan = buildToolPlan([searchTool, deleteTool], adminContext);
    expect(adminPlan).toHaveLength(2);
    expect(adminPlan.map(t => t.name)).toEqual(['search_web', 'delete_database']);

    const viewerPlan = buildToolPlan([searchTool, deleteTool], viewerContext);
    expect(viewerPlan).toHaveLength(1);
    expect(viewerPlan[0].name).toBe('search_web');
  });

  test('Sandbox isolation — restricted sandbox hides high+critical tools', () => {
    const lowTool = registerDescriptor(makeTool('safe_tool'), { riskLevel: 'low' });
    const highTool = registerDescriptor(makeTool('dangerous_tool'), { riskLevel: 'high' });

    const plan = buildToolPlan([lowTool, highTool], viewerContext);
    expect(plan).toHaveLength(1);
    expect(plan[0].name).toBe('safe_tool');
  });

  test('Full sandbox admin sees all tools regardless of risk', () => {
    const tools = [
      registerDescriptor(makeTool('t1'), { riskLevel: 'low' }),
      registerDescriptor(makeTool('t2'), { riskLevel: 'medium' }),
      registerDescriptor(makeTool('t3'), { riskLevel: 'high' }),
      registerDescriptor(makeTool('t4'), { riskLevel: 'critical', allowedRoles: ['admin'] }),
    ];

    const plan = buildToolPlan(tools, adminContext);
    expect(plan).toHaveLength(4);
  });

  test('Self-documenting — formatToolPlan includes cost hints and risk hints', () => {
    const expensiveTool: Tool = {
      name: 'expensive_tool',
      description: 'Costs money to run',
      parameters: { type: 'object', properties: {} },
      execute: async () => ({ done: true }),
    };
    const tool = registerDescriptor(expensiveTool, {
      estimatedCostPerCall: 0.05,
      riskLevel: 'medium',
    });

    const prompt = formatToolPlan([tool]);
    expect(prompt).toContain('expensive_tool');
    expect(prompt).toContain('$0.0500');
    expect(prompt).toContain('[risk: medium]');
    expect(prompt).toContain('```tool_call');
  });

  test('Environment blocking — production blocks dangerous tools', () => {
    const tool = registerDescriptor(makeTool('drop_table'), {
      riskLevel: 'critical',
      availability: { blockedEnvs: ['production'] },
    });

    const prodContext: ToolPlanContext = {
      ...adminContext,
      environment: 'production',
    };

    const devPlan = buildToolPlan([tool], adminContext);
    expect(devPlan).toHaveLength(1);

    const prodPlan = buildToolPlan([tool], prodContext);
    expect(prodPlan).toHaveLength(0);
  });

  test('Capability requirement — tool requiring network hidden without network', () => {
    const tool = registerDescriptor(makeTool('search_web'), {
      availability: { requires: ['network'] },
    });

    const noNetPlan = buildToolPlan([tool], emptyContext);
    expect(noNetPlan).toHaveLength(0);

    const withNetPlan = buildToolPlan([tool], viewerContext);
    expect(withNetPlan).toHaveLength(1);
  });

  test('planAndFormat returns empty string when no tools visible', () => {
    const criticalTool = registerDescriptor(makeTool('danger'), {
      riskLevel: 'critical',
    });

    const result = planAndFormat([criticalTool], viewerContext);
    expect(result).toBe('');
  });
});

describe('Tool Descriptor System — Edge cases', () => {
  beforeEach(() => {
    clearDescriptors();
  });

  test('Empty descriptor list returns empty array', () => {
    const plan = buildToolPlan([], viewerContext);
    expect(plan).toEqual([]);
  });

  test('Empty descriptor list format returns empty string', () => {
    const prompt = formatToolPlan([]);
    expect(prompt).toBe('');
  });

  test('Null/undefined context returns empty array (safety)', () => {
    const tool = registerDescriptor(makeTool('test'));
    const plan = buildToolPlan([tool], null as unknown as ToolPlanContext);
    expect(plan).toEqual([]);
  });

  test('Tool with empty allowedRoles ([]) is effectively disabled', () => {
    const tool = registerDescriptor(makeTool('no_role'), {
      allowedRoles: [],
    });

    const plan = buildToolPlan([tool], adminContext);
    expect(plan).toHaveLength(0);
  });

  test('Tool with no descriptor metadata at all — defaults pass through', () => {
    const tool: ToolDescriptor = {
      name: 'bare_tool',
      description: 'No metadata',
      parameters: {},
      execute: async () => ({}),
    };

    const plan = buildToolPlan([tool], viewerContext);
    expect(plan).toHaveLength(1);
    expect(plan[0].name).toBe('bare_tool');
  });

  test('Tool with empty availability array fields treated as pass-through', () => {
    const tool = registerDescriptor(makeTool('empty_avail'), {
      availability: { requires: [], blockedEnvs: [] },
    });

    const plan = buildToolPlan([tool], viewerContext);
    expect(plan).toHaveLength(1);
  });

  test('Multiple category/sandbox combos filter independently', () => {
    const tools = [
      registerDescriptor(makeTool('low_viewer'), { riskLevel: 'low' }),
      registerDescriptor(makeTool('medium_viewer'), { riskLevel: 'medium' }),
      registerDescriptor(makeTool('high_viewer'), { riskLevel: 'high' }),
      registerDescriptor(makeTool('crit_viewer'), { riskLevel: 'critical' }),
    ];

    const restrictedPlan = buildToolPlan(tools, viewerContext);
    expect(restrictedPlan).toHaveLength(1);
    expect(restrictedPlan[0].name).toBe('low_viewer');

    const standardContext: ToolPlanContext = {
      ...viewerContext,
      sandbox: 'standard',
    };
    const standardPlan = buildToolPlan(tools, standardContext);
    expect(standardPlan).toHaveLength(2);
    expect(standardPlan.map(t => t.name).sort()).toEqual(['low_viewer', 'medium_viewer']);

    const fullPlan = buildToolPlan(tools, adminContext);
    expect(fullPlan).toHaveLength(4);
  });

  test('Max tools per plan caps output', () => {
    const tools = [];
    for (let i = 0; i < 10; i++) {
      tools.push(registerDescriptor(makeTool(`tool_${i}`), { riskLevel: 'low' }));
    }

    const plan = buildToolPlan(tools, viewerContext, 3);
    expect(plan).toHaveLength(3);
  });

  test('Duplicate tool names — last registered wins', () => {
    const t1 = registerDescriptor(makeTool('duplicate'), { riskLevel: 'low' });
    const t2 = registerDescriptor(makeTool('duplicate'), { riskLevel: 'high' });

    expect(getDescriptor('duplicate')?.riskLevel).toBe('high');
  });

  test('registerDescriptorRaw stores without validation', () => {
    const raw: ToolDescriptor = {
      name: 'raw_tool',
      description: 'Directly stored',
      parameters: {},
      execute: async () => ({}),
      riskLevel: 'critical',
    };
    registerDescriptorRaw(raw);

    expect(getDescriptor('raw_tool')).toBe(raw);
    expect(getAllDescriptors()).toHaveLength(1);
  });

  test('getDescriptor returns undefined for unknown tool', () => {
    expect(getDescriptor('nonexistent')).toBeUndefined();
  });

  test('clearDescriptors clears all state', () => {
    registerDescriptor(makeTool('tool_a'), {});
    registerDescriptor(makeTool('tool_b'), {});
    expect(getAllDescriptors()).toHaveLength(2);

    clearDescriptors();
    expect(getAllDescriptors()).toHaveLength(0);
  });
});

describe('Tool Descriptor System — Worst-case scenarios', () => {
  beforeEach(() => {
    clearDescriptors();
  });

  test('The Over-Permissive Config — critical tool with viewer role still blocked by sandbox', () => {
    const deleteDb = registerDescriptor(makeTool('delete_database'), {
      riskLevel: 'critical',
      allowedRoles: ['viewer'],
      requiresApproval: false,
    });

    const plan = buildToolPlan([deleteDb], viewerContext);
    expect(plan).toHaveLength(0);
  });

  test('The Empty Sandbox — no capabilities = only tools without requires', () => {
    const netTool = registerDescriptor(makeTool('needs_network'), {
      availability: { requires: ['network'] },
    });
    const basicTool = registerDescriptor(makeTool('basic_tool'), {
      riskLevel: 'low',
    });

    const plan = buildToolPlan([netTool, basicTool], emptyContext);
    expect(plan).toHaveLength(1);
    expect(plan[0].name).toBe('basic_tool');
  });

  test('The Role Escalation — LLM cannot override role (role is server-side)', () => {
    const adminOnly = registerDescriptor(makeTool('delete_all'), {
      allowedRoles: ['admin'],
      riskLevel: 'critical',
    });

    const viewerTryingAdmin: ToolPlanContext = {
      ...viewerContext,
      userRole: 'viewer',
    };

    const plan = buildToolPlan([adminOnly], viewerTryingAdmin);
    expect(plan).toHaveLength(0);
  });

  test('The Category Bloat — 200 tools all general category, filtered correctly', () => {
    const tools: ToolDescriptor[] = [];
    for (let i = 0; i < 200; i++) {
      tools.push({
        name: `tool_${i}`,
        description: `Tool ${i}`,
        parameters: {},
        execute: async () => ({}),
      });
    }

    const plan = buildToolPlan(tools, viewerContext, 50);
    expect(plan).toHaveLength(50);
  });

  test('The Phantom Capability — tool requires capability but execution fails later', () => {
    const netTool = registerDescriptor(makeTool('network_tool'), {
      availability: { requires: ['network'] },
    });

    const plan = buildToolPlan([netTool], viewerContext);
    expect(plan).toHaveLength(1);

    const prompt = formatToolPlan(plan);
    expect(prompt).toContain('network_tool');
  });

  test('The Contradictory Descriptor — blockedEnvs wins over allowedRoles', () => {
    const tool = registerDescriptor(makeTool('conflicting_tool'), {
      riskLevel: 'critical',
      allowedRoles: ['admin'],
      availability: { blockedEnvs: ['production'] },
    });

    const prodAdmin: ToolPlanContext = {
      ...adminContext,
      environment: 'production',
    };

    const plan = buildToolPlan([tool], prodAdmin);
    expect(plan).toHaveLength(0);
  });

  test('The Cost Surprise — cost hint is advisory only, not enforced', () => {
    const cheap = registerDescriptor(makeTool('cheap_tool'), {
      estimatedCostPerCall: 0,
    });
    const expensive = registerDescriptor(makeTool('expensive_tool'), {
      estimatedCostPerCall: 0.50,
    });

    const plan = buildToolPlan([cheap, expensive], adminContext);
    expect(plan).toHaveLength(2);
  });

  test('The Zombie Descriptor — unregistered tool formats as bare descriptor', () => {
    const bareTool: ToolDescriptor = {
      name: 'orphan_tool',
      description: 'No longer registered but still in list',
      parameters: {},
      execute: async () => ({}),
    };

    const plan = buildToolPlan([bareTool], viewerContext);
    expect(plan).toHaveLength(1);
  });

  test('buildPromptFromRegistry — tools without descriptors warn and use bare metadata', () => {
    const bare = makeTool('unregistered_tool');

    const prompt = buildPromptFromRegistry([bare], viewerContext);
    expect(prompt).toContain('unregistered_tool');
    expect(prompt).toContain('## Available Tools');
  });

  test('buildPromptFromRegistry — no context falls back to raw prompt', () => {
    const bare = makeTool('fallback_tool');

    const prompt = buildPromptFromRegistry([bare]);
    expect(prompt).toContain('fallback_tool');
    expect(prompt).toContain('After the tool executes');
  });

  test('RequiresApproval tool visible in full sandbox, hidden in restricted', () => {
    const approvalTool = registerDescriptor(makeTool('needs_approval'), {
      requiresApproval: true,
      riskLevel: 'high',
    });

    const restrictedPlan = buildToolPlan([approvalTool], viewerContext);
    expect(restrictedPlan).toHaveLength(0);

    const fullPlan = buildToolPlan([approvalTool], adminContext);
    expect(fullPlan).toHaveLength(1);
  });

  test('Standard sandbox blocks critical and high, allows medium and low', () => {
    const low = registerDescriptor(makeTool('low_risk'), { riskLevel: 'low' });
    const medium = registerDescriptor(makeTool('medium_risk'), { riskLevel: 'medium' });
    const high = registerDescriptor(makeTool('high_risk'), { riskLevel: 'high' });
    const critical = registerDescriptor(makeTool('critical_risk'), { riskLevel: 'critical' });

    const stdCtx: ToolPlanContext = { ...viewerContext, sandbox: 'standard' };
    const plan = buildToolPlan([low, medium, high, critical], stdCtx);
    expect(plan).toHaveLength(2);
    expect(plan.map(t => t.name).sort()).toEqual(['low_risk', 'medium_risk']);
  });

  test('getPlanHealth returns accurate metadata counts', () => {
    registerDescriptor(makeTool('a'), { riskLevel: 'low', estimatedCostPerCall: 0.01, allowedRoles: ['admin'] });
    registerDescriptor(makeTool('b'), { riskLevel: 'medium' });
    registerDescriptor(makeTool('c'), {});

    const health = getPlanHealth();
    expect(health.total).toBe(3);
    expect(health.withRisk).toBe(2);
    expect(health.withCost).toBe(1);
    expect(health.withRoles).toBe(1);
  });
});
