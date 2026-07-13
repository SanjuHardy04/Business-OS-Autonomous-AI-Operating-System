import {
  type Citation, type SourceReliability,
  generateTrustEventId,
} from './types';
import { getConfig } from './config';

export interface CitationInput {
  claim: string;
  sourceType: SourceReliability;
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
}

export interface CitationResult {
  citations: Citation[];
  blocked: boolean;
  reason: string;
}

export function generateCitation(input: CitationInput): CitationResult {
  const config = getConfig();
  const citations: Citation[] = [];
  let blocked = false;
  let reason = '';

  if (!input.sourceId || input.sourceId.trim().length === 0) {
    return {
      citations: [{
        citation: 'Source: No matching policy found. Ask human for clarification.',
        sourceId: '',
        sourceTitle: 'No Source',
        sourceUrl: '',
        matchStatus: 'not_found',
        matchedAt: new Date().toISOString(),
      }],
      blocked: true,
      reason: 'No source ID provided — cannot verify claim',
    };
  }

  if (!input.sourceTitle || input.sourceTitle.trim().length === 0) {
    citations.push({
      citation: `Source: ${input.sourceId}`,
      sourceId: input.sourceId,
      sourceTitle: 'Unnamed Source',
      sourceUrl: input.sourceUrl || '',
      matchStatus: 'ambiguous',
      matchedAt: new Date().toISOString(),
    });
    reason = 'Source title is empty — citation marked ambiguous';
  } else {
    citations.push({
      citation: input.sourceTitle.length > 80
        ? `[source: ${input.sourceTitle.slice(0, 77)}...]`
        : `[source: ${input.sourceTitle}]`,
      sourceId: input.sourceId,
      sourceTitle: input.sourceTitle,
      sourceUrl: input.sourceUrl || '',
      matchStatus: 'matched',
      matchedAt: new Date().toISOString(),
    });
  }

  return { citations, blocked, reason };
}

export function resolveCitationSummary(citations: Citation[], maxInline: number): { inline: string; appendix: string | null } {
  if (citations.length === 0) return { inline: '', appendix: null };

  const resolved = citations.filter(c => c.matchStatus === 'matched');
  const unresolved = citations.filter(c => c.matchStatus !== 'matched');

  let inline = '';
  const inlineCitations = resolved.slice(0, maxInline);
  const remaining = resolved.slice(maxInline);

  for (const c of inlineCitations) {
    if (inline) inline += ' ';
    inline += c.citation;
  }

  for (const c of unresolved) {
    if (inline) inline += ' ';
    inline += c.citation;
  }

  let appendix: string | null = null;
  if (remaining.length > 0) {
    appendix = `See also: ${remaining.map(c => `${c.sourceTitle}`).join(', ')}`;
  }

  return { inline, appendix };
}
