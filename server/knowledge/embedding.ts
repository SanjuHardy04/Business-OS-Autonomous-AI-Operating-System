import { logger } from '../observability/logger';
import { getConfig } from './store';
import { MAX_VECTOR_DIMENSIONS } from './types';

const OPENAI_EMBEDDING_URL = 'https://api.openai.com/v1/embeddings';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('knowledge-embed', `[${ts}] [${level}] ${msg}${extraStr}`);
}

let embeddingApiKey: string | null = null;

export function setEmbeddingApiKey(key: string | null): void {
  embeddingApiKey = key ?? '';
}

export function clearEmbeddingApiKey(): void {
  embeddingApiKey = '';
}

async function callOpenAIEmbedding(text: string, model: string): Promise<number[] | null> {
  if (!embeddingApiKey) {
    log('WARN', 'No embedding API key configured');
    return null;
  }
  try {
    const response = await fetch(OPENAI_EMBEDDING_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${embeddingApiKey}`,
      },
      body: JSON.stringify({
        input: text.slice(0, 8000),
        model,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      log('WARN', `OpenAI embedding API returned ${response.status}`);
      return null;
    }
    const data = await response.json() as { data: { embedding: number[] }[] };
    if (!data.data || data.data.length === 0) return null;
    return data.data[0].embedding;
  } catch (err) {
    log('WARN', `OpenAI embedding call failed`, { error: err instanceof Error ? err.message : 'Unknown' });
    return null;
  }
}

function generateLocalEmbedding(text: string): number[] {
  const dims = 384;
  const vector: number[] = new Array(dims).fill(0);
  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  const uniqueWords = [...new Set(words)];
  const hashFn = (word: string, seed: number): number => {
    let hash = seed;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash) + word.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  };
  for (const word of uniqueWords) {
    const freq = words.filter(w => w === word).length / words.length;
    for (let d = 0; d < dims; d++) {
      vector[d] += (hashFn(word, d + 1) % 1000) / 1000 * freq;
    }
  }
  const magnitude = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));
  if (magnitude > 0) {
    for (let d = 0; d < dims; d++) {
      vector[d] /= magnitude;
    }
  }
  return vector;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const config = getConfig();
  if (!config.useLocalEmbedding) {
    const apiResult = await callOpenAIEmbedding(text, config.embeddingModel);
    if (apiResult) return apiResult;
    log('WARN', 'OpenAI embedding failed, falling back to local embedding');
  }
  return generateLocalEmbedding(text);
}

function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 1);
}

function buildInvertedIndex(docs: { id: string; content: string }[]): Map<string, Map<string, number>> {
  const index = new Map<string, Map<string, number>>();
  const docCount = docs.length;
  for (const doc of docs) {
    const tokens = tokenize(doc.content);
    const uniqueTokens = [...new Set(tokens)];
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of uniqueTokens) {
      const termFreq = (tf.get(t) || 1) / tokens.length;
      const docFreq = Math.log((docCount + 1) / (1 + 1)) + 1;
      if (!index.has(t)) index.set(t, new Map());
      index.get(t)!.set(doc.id, termFreq * docFreq);
    }
  }
  return index;
}

export function bm25Search(
  query: string,
  docs: { id: string; content: string }[],
  maxResults: number,
): { id: string; score: number }[] {
  if (docs.length === 0) return [];
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];
  const index = buildInvertedIndex(docs);
  const scores = new Map<string, number>();
  const k1 = 1.5;
  const b = 0.75;
  const avgDocLen = docs.reduce((s, d) => s + tokenize(d.content).length, 0) / docs.length || 1;
  for (const doc of docs) {
    const tokens = tokenize(doc.content);
    const docLen = tokens.length;
    let score = 0;
    const docTokens = new Set(tokens);
    for (const qt of queryTokens) {
      const postings = index.get(qt);
      if (!postings || !postings.has(doc.id)) continue;
      const idf = Math.log((docs.length - (postings.size || 0) + 0.5) / ((postings.size || 0) + 0.5) + 1);
      const tf = docTokens.has(qt) ? (tokens.filter(t => t === qt).length / docLen) : 0;
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / avgDocLen))));
    }
    if (score > 0) scores.set(doc.id, score);
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxResults)
    .map(([id, score]) => ({ id, score: Math.min(1, score / 10) }));
}

export { generateLocalEmbedding };
