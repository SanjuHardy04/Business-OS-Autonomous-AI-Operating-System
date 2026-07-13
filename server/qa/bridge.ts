import type { CheckResult, CheckType, QARule, QAResult, QAMessage, GateAction } from './types';
import { QAResultSchema, CHECK_TYPES, GATE_ACTIONS } from './types';
import { runAllChecks } from './checker';
import { computeScore, detectOscillation, needDeepScan } from './scorer';
import { applyGate } from './gate';
import { getConfig } from './config';

export interface QAService {
  checkMessage(message: QAMessage, rules: QARule[]): QAResult;
}

export interface CommBusLike {
  send(sender: string, target: string, payload: Record<string, unknown>, tier?: string): { success: boolean; messageId?: string };
}

export function createQAService(rules: QARule[]): QAService {
  return {
    checkMessage(message: QAMessage, additionalRules?: QARule[]): QAResult {
      const allRules = [...rules, ...(additionalRules ?? [])];
      const startTime = Date.now();
      const checks = runAllChecks({
        content: message.content,
        contentType: message.contentType,
        department: message.department,
        agentId: message.senderAgentId,
        rules: allRules,
        context: undefined,
      });

      const gateResult = applyGate({
        messageId: message.messageId,
        content: message.content,
        agentId: message.senderAgentId,
        department: message.department,
        checks,
        rules: allRules,
        timestamp: message.timestamp,
      });

      const result: QAResult = {
        messageId: message.messageId,
        agentId: message.senderAgentId,
        department: message.department,
        outputLength: message.content.length,
        checks,
        overallScore: gateResult.score,
        gateAction: gateResult.action,
        durationMs: Date.now() - startTime,
        rewrittenOutput: gateResult.rewrittenOutput,
        deferred: gateResult.deferred,
        pendingDeepScan: gateResult.pendingDeepScan,
        timestamp: message.timestamp,
      };

      return QAResultSchema.parse(result);
    },
  };
}

export function createCommBridge(qaService: QAService, commBus: CommBusLike) {
  return {
    interceptAndCheck(
      message: QAMessage,
      rules: QARule[],
    ): { result: QAResult; shouldDeliver: boolean } {
      const result = qaService.checkMessage(message, rules);

      if (result.gateAction === 'approved' || result.gateAction === 'rewritten') {
        const contentToDeliver = result.rewrittenOutput ?? message.content;
        commBus.send(
          message.senderAgentId,
          `qa-bridge`,
          {
            originalMessageId: message.messageId,
            qaAction: result.gateAction,
            qaScore: result.overallScore,
            approvedContent: contentToDeliver,
            originalContent: message.content,
          },
          'AT_LEAST_ONCE',
        );
        return { result, shouldDeliver: true };
      }

      if (result.gateAction === 'blocked') {
        commBus.send(
          'qa-bridge',
          message.senderAgentId,
          {
            event: 'output_blocked',
            messageId: message.messageId,
            issues: result.checks.flatMap(c => c.issues),
            suggestions: result.checks.flatMap(c => c.suggestions),
            score: result.overallScore,
          },
          'AT_LEAST_ONCE',
        );
        return { result, shouldDeliver: false };
      }

      if (result.gateAction === 'quarantined') {
        commBus.send(
          'qa-bridge',
          message.senderAgentId,
          {
            event: 'output_quarantined',
            messageId: message.messageId,
            reason: 'Critical QA violation',
            highestIssues: result.checks
              .filter(c => c.score < 0.2)
              .map(c => ({ checkType: c.checkType, issues: c.issues })),
          },
          'AT_LEAST_ONCE',
        );
        return { result, shouldDeliver: false };
      }

      return { result, shouldDeliver: true };
    },
  };
}
