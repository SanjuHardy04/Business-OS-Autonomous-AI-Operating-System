import type { ToolResult } from '../types';
import { SandboxViolationError } from './sandbox-types';

export interface TaggedToolResult extends ToolResult {
  sandboxTag?: string;
}

export function tagResult(result: ToolResult, agentId: string): TaggedToolResult {
  return { ...result, sandboxTag: agentId };
}

export function filterSandboxedResults(results: ToolResult[], agentId: string): ToolResult[] {
  return results.filter(r => {
    const tagged = r as TaggedToolResult;
    if (!tagged.sandboxTag) return true;
    return tagged.sandboxTag === agentId;
  });
}

export function enforceResultTag(
  result: ToolResult,
  expectedAgentId: string,
): ToolResult {
  const tagged = result as TaggedToolResult;
  if (tagged.sandboxTag && tagged.sandboxTag !== expectedAgentId) {
    throw new SandboxViolationError(
      'cross_agent',
      `Cross-agent data leak blocked: result tagged for "${tagged.sandboxTag}" but expected "${expectedAgentId}"`,
      result.name,
      expectedAgentId,
    );
  }
  return result;
}
