import { SandboxConfig, SandboxContext, SandboxViolationError, type SandboxViolationType } from './sandbox-types';
import { getSandboxRoot, ensureSandboxDir, SandboxFS } from './sandbox-fs';
import { SandboxProcess, type SandboxProcessResult } from './sandbox-process';
import { tagResult, enforceResultTag, type TaggedToolResult } from './sandbox-data';
import { getSandboxConfig, recordViolation } from './sandbox-store';
import type { Tool, ToolResult } from '../types';

export interface SandboxExecuteOptions {
  tool: Tool;
  args: Record<string, unknown>;
  agentId: string;
  execute: () => Promise<unknown>;
}

export class Sandbox {
  public readonly context: SandboxContext;
  public readonly fs: SandboxFS;
  public readonly process: SandboxProcess;

  constructor(context: SandboxContext) {
    this.context = context;
    this.fs = new SandboxFS(context);
    this.process = new SandboxProcess(context);
  }

  static async create(agentId: string, config?: SandboxConfig): Promise<Sandbox> {
    const effectiveConfig = config ?? getSandboxConfig(agentId);
    const sandboxRoot = getSandboxRoot(agentId);
    const context: SandboxContext = {
      agentId,
      sandboxRoot,
      config: effectiveConfig,
    };
    if (effectiveConfig.enabled) {
      await ensureSandboxDir(context);
    }
    return new Sandbox(context);
  }

  async executeTool(options: SandboxExecuteOptions): Promise<ToolResult> {
    const { tool, args, agentId, execute } = options;
    const toolName = tool.name;
    const toolCallId = `tc_${crypto.randomUUID().slice(0, 8)}`;
    const startTime = Date.now();

    try {
      const result = await execute();
      const elapsed = Date.now() - startTime;
      const tagged = tagResult(
        { toolCallId, name: toolName, result, duration: elapsed },
        agentId,
      );
      enforceResultTag(tagged, agentId);
      return tagged;
    } catch (err) {
      const elapsed = Date.now() - startTime;
      const errMsg = err instanceof Error ? err.message : String(err);

      if (err instanceof SandboxViolationError) {
        recordViolation(agentId, err.type, err.message, toolName);
      }

      return {
        toolCallId,
        name: toolName,
        result: null,
        error: errMsg,
        duration: elapsed,
      };
    }
  }

  get isEnabled(): boolean {
    return this.context.config.enabled;
  }
}
