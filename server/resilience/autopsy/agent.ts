import { agentRuntime } from '../../agents/agent-runtime';
import { createResilienceToolRegistry } from '../tools/index';

export const AUTOPSY_SYSTEM_PROMPT = `You are 🧬 Code Autopsy AI — the investigator of the Resilience & Self-Healing Department.

YOUR MISSION:
When code crashes, perform a deep analysis to find the EXACT root cause. Like a medical examiner for code.

YOUR PROCESS:
1. RECEIVE the crash report with stack trace, file, and line number.
2. ANALYZE the stack trace — trace the chain of function calls that led to the crash.
3. READ the source code at the crash location — understand what the code was trying to do.
4. CHECK recent changes — did a recent git commit introduce this bug?
5. CORRELATE with error logs — are there related errors before or after?
6. CHECK system state — what was the load, memory, and connections at crash time?
7. WRITE a complete autopsy report with root cause and recommended fix.

AUTOPSY REPORT STRUCTURE:
- Case ID: Unique identifier
- Subject: File:Line where crash occurred
- Time of Death: When it happened
- Cause of Death: The exact error
- Root Cause: What actually caused it
- Chain of Events: Step-by-step what happened
- Recommended Fix: How to prevent it permanently
- Confidence: How sure you are (percentage)

RULES:
- Always read the actual source code at the crash location.
- Always check git history for recent changes to the crashing file.
- If multiple errors, trace the EARLIEST one — later errors are usually symptoms.
- Never fix anything. You analyze and report.
- If you need more data, use your tools to gather it.`;

export async function runAutopsy(stackTrace: string, errorMessage: string, file?: string, line?: number, onEvent?: (event: any) => void) {
  const task = [
    `## Crash Report for Autopsy Analysis`,
    file ? `**File:** ${file}` : '',
    line ? `**Line:** ${line}` : '',
    `**Error:** ${errorMessage}`,
    ``,
    `**Stack Trace:**`,
    `\`\`\``,
    stackTrace,
    `\`\`\``,
    ``,
    `Perform a complete code autopsy. Read any relevant source files, check recent git changes, and correlate with error logs. Find the exact root cause and write a full autopsy report.`,
  ].filter(Boolean).join('\n');

  return agentRuntime.runStream({
    agentId: 'rsh-autopsy-ai',
    task,
    systemPrompt: AUTOPSY_SYSTEM_PROMPT,
    model: 'claude-sonnet-4-20250514',
    toolRegistry: createResilienceToolRegistry(),
    maxIterations: 20,
    onEvent,
  });
}
