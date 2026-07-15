import { describe, test, expect, beforeEach } from 'bun:test';
import { ToolRegistry } from '../../agents/tool-registry';
import { DescriptorRegistry } from '../descriptor-registry';
import { clearDescriptors, getAllDescriptors, getDescriptor, getPlanHealth, isToolAllowedInContext } from '../descriptor';
import type { Tool } from '../../agents/types';
import type { ToolPlanContext } from '../descriptor-types';

function makeTool(name: string, description = 'A test tool'): Tool {
  return { name, description, parameters: {}, execute: async () => ({}) };
}

const adminContext: ToolPlanContext = {
  sandbox: 'full', userRole: 'admin', environment: 'development',
  agentId: 'test-agent', availableCapabilities: ['network', 'filesystem'],
};

const viewerContext: ToolPlanContext = {
  sandbox: 'restricted', userRole: 'viewer', environment: 'production',
  agentId: 'test-agent', availableCapabilities: [],
};

describe('P0 #6 — DescriptorRegistry (Tool Registry + Descriptor Integration)', () => {

  beforeEach(() => {
    clearDescriptors();
  });

  describe('ToolRegistry with descriptor auto-registration', () => {
    test('register with descriptor metadata auto-registers descriptor', () => {
      const reg = new ToolRegistry();
      const tool = makeTool('search_web', 'Search the web');
      reg.register(tool, {
        descriptor: { riskLevel: 'low', allowedRoles: ['admin'] },
      });
      expect(reg.size).toBe(1);
      const desc = getDescriptor('search_web');
      expect(desc).toBeDefined();
      expect(desc!.riskLevel).toBe('low');
      expect(desc!.allowedRoles).toEqual(['admin']);
    });

    test('register without descriptor does not create descriptor', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('simple_tool'));
      expect(reg.size).toBe(1);
      expect(getDescriptor('simple_tool')).toBeUndefined();
    });

    test('registerMany with shared descriptor options', () => {
      const reg = new ToolRegistry();
      reg.registerMany(
        [makeTool('tool_a'), makeTool('tool_b')],
        { descriptor: { riskLevel: 'high', allowedRoles: ['admin'] } },
      );
      expect(getDescriptor('tool_a')!.riskLevel).toBe('high');
      expect(getDescriptor('tool_b')!.riskLevel).toBe('high');
    });

    test('getPlan filters tools by context', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('admin_only'), {
        descriptor: { allowedRoles: ['admin'] },
      });
      reg.register(makeTool('public_tool'), {
        descriptor: { allowedRoles: ['admin', 'viewer'] },
      });
      const plan = reg.getPlan(adminContext);
      expect(plan.length).toBe(2);
      const viewerPlan = reg.getPlan(viewerContext);
      expect(viewerPlan.length).toBe(1);
      expect(viewerPlan[0].name).toBe('public_tool');
    });

    test('planAndFormat returns formatted string', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('test_tool', 'Does something'), {
        descriptor: { riskLevel: 'low', estimatedCostPerCall: 0.001 },
      });
      const output = reg.planAndFormat(adminContext);
      expect(output).toContain('test_tool');
      expect(output).toContain('$0.0010');
    });
  });

  describe('DescriptorRegistry wrapper', () => {
    test('creates empty registry', () => {
      const dr = new DescriptorRegistry();
      expect(dr.availableTools).toBe(0);
      expect(dr.registeredDescriptors).toBe(0);
    });

    test('wraps existing ToolRegistry', () => {
      const tr = new ToolRegistry();
      tr.register(makeTool('wrapped_tool'));
      const dr = new DescriptorRegistry(tr);
      expect(dr.availableTools).toBe(1);
    });

    test('register with descriptor calls through', () => {
      const dr = new DescriptorRegistry();
      dr.register(makeTool('managed_tool'), {
        descriptor: { riskLevel: 'critical', allowedRoles: ['admin'] },
      });
      expect(dr.availableTools).toBe(1);
      expect(dr.registeredDescriptors).toBe(1);
      expect(getDescriptor('managed_tool')!.riskLevel).toBe('critical');
    });

    test('health returns accurate counts', () => {
      const dr = new DescriptorRegistry();
      dr.register(makeTool('t1'), { descriptor: { riskLevel: 'low' } });
      dr.register(makeTool('t2'), { descriptor: { riskLevel: 'high', estimatedCostPerCall: 0.01 } });
      const h = dr.health();
      expect(h.total).toBe(2);
      expect(h.withRisk).toBe(2);
      expect(h.withCost).toBe(1);
    });

    test('clear wipes both registry and descriptors', () => {
      const dr = new DescriptorRegistry();
      dr.register(makeTool('x'), { descriptor: { riskLevel: 'low' } });
      expect(dr.availableTools).toBe(1);
      expect(dr.registeredDescriptors).toBe(1);
      dr.clear();
      expect(dr.availableTools).toBe(0);
      expect(dr.registeredDescriptors).toBe(0);
    });
  });

  describe('isToolAllowedInContext', () => {
    test('unknown tool is allowed', () => {
      expect(isToolAllowedInContext('ghost_tool', adminContext)).toBe(true);
    });

    test('role-gated tool blocked for wrong role', () => {
      expect(isToolAllowedInContext('unknown_tool', adminContext)).toBe(true);
      const reg = new ToolRegistry();
      reg.register(makeTool('admin_only'), {
        descriptor: { allowedRoles: ['admin'] },
      });
      expect(isToolAllowedInContext('admin_only', viewerContext)).toBe(false);
      expect(isToolAllowedInContext('admin_only', adminContext)).toBe(true);
    });

    test('sandbox blocks critical tools for restricted', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('dangerous_tool'), {
        descriptor: { riskLevel: 'critical' },
      });
      const restricted: ToolPlanContext = {
        sandbox: 'restricted', userRole: 'admin', environment: 'development',
        agentId: 'test', availableCapabilities: [],
      };
      expect(isToolAllowedInContext('dangerous_tool', restricted)).toBe(false);
      expect(isToolAllowedInContext('dangerous_tool', adminContext)).toBe(true);
    });

    test('environment blocking works', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('prod_safe'), {
        descriptor: { availability: { blockedEnvs: ['production'] } },
      });
      const prod: ToolPlanContext = {
        sandbox: 'full', userRole: 'admin', environment: 'production',
        agentId: 'test', availableCapabilities: [],
      };
      expect(isToolAllowedInContext('prod_safe', prod)).toBe(false);
      expect(isToolAllowedInContext('prod_safe', adminContext)).toBe(true);
    });

    test('capability requirement filters tools', () => {
      const reg = new ToolRegistry();
      reg.register(makeTool('needs_network'), {
        descriptor: { availability: { requires: ['network'] } },
      });
      const noNet: ToolPlanContext = {
        sandbox: 'full', userRole: 'admin', environment: 'development',
        agentId: 'test', availableCapabilities: [],
      };
      expect(isToolAllowedInContext('needs_network', noNet)).toBe(false);
      expect(isToolAllowedInContext('needs_network', adminContext)).toBe(true);
    });
  });

  describe('AgentRuntime integration with planContext', () => {
    test('planContext filters tool calls at execution level', () => {
      const registry = new ToolRegistry();
      registry.register(makeTool('allowed_tool', 'Tool that is allowed'), {
        descriptor: { allowedRoles: ['admin'] },
      });
      registry.register(makeTool('blocked_tool', 'Tool that is blocked'), {
        descriptor: { allowedRoles: ['founder'] },
      });

      const plan = registry.getPlan(adminContext);
      const planNames = plan.map(d => d.name);
      expect(planNames).toContain('allowed_tool');
      expect(planNames).not.toContain('blocked_tool');
    });

    test('getPlan limits tools by maxTools', () => {
      const registry = new ToolRegistry();
      for (let i = 0; i < 10; i++) {
        registry.register(makeTool(`tool_${i}`));
      }
      const plan = registry.getPlan(adminContext, 3);
      expect(plan.length).toBe(3);
    });

    test('getPlan returns empty for null context', () => {
      const registry = new ToolRegistry();
      registry.register(makeTool('t'));
      const plan = registry.getPlan(null as any);
      expect(plan).toEqual([]);
    });
  });
});
