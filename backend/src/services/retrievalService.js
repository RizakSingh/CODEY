import { topKChunks } from './vectorSearchService.js';
import { rankByKeywords } from './lexicalSearchService.js';

const RRF_K = 60;

const hasEmbedding = (chunk) => chunk.embedding?.length > 0;

/**
 * Picks the chunks to answer from.
 *
 * - Every chunk embedded: cosine similarity, as in vectorSearchService.
 * - Some or none embedded yet (or the question couldn't be embedded): keyword
 *   ranking, merged by reciprocal rank with the chunks that are embedded.
 */
export function retrieveChunks(question, queryEmbedding, chunks, k = 5) {
  const embedded = queryEmbedding ? chunks.filter(hasEmbedding) : [];
  if (embedded.length === chunks.length) return topKChunks(queryEmbedding, chunks, k);

  const merged = new Map();
  const add = (ranked) =>
    ranked.slice(0, k * 4).forEach((chunk, rank) => {
      const key = `${chunk.filePath}:${chunk.startLine}`;
      const entry = merged.get(key) ?? { ...chunk, score: 0 };
      entry.score += 1 / (RRF_K + rank + 1);
      merged.set(key, entry);
    });
  add(rankByKeywords(question, chunks));
  if (embedded.length > 0) add(topKChunks(queryEmbedding, embedded, k * 4));

  const best = [...merged.values()].sort((a, b) => b.score - a.score).slice(0, k);
  // "What is this repo?" can match no keyword at all: start from the README.
  return best.length > 0 ? best : overviewChunks(chunks, k);
}

function overviewChunks(chunks, k) {
  const depth = (c) => c.filePath.split('/').length;
  const isReadme = (c) => (/(^|\/)readme/i.test(c.filePath) ? 0 : 1);
  return [...chunks]
    .sort((a, b) => isReadme(a) - isReadme(b) || depth(a) - depth(b) || a.startLine - b.startLine)
    .slice(0, k)
    .map((chunk) => ({ ...chunk, score: 0 }));
}
