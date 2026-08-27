/**
 * Brute-force cosine similarity over chunks already fetched from MongoDB.
 *
 * At the scale of a demo (a repo capped at MAX_FILES_PER_REPO files, so at
 * most a few thousand chunks) comparing a query embedding against every
 * stored chunk in Node is fast enough and needs zero extra infrastructure.
 * See README "Why this design" for the documented upgrade path to MongoDB
 * Atlas `$vectorSearch` at a larger scale.
 *
 * Pure functions, no MongoDB dependency - fully unit-testable.
 */

export function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    throw new Error('Vectors must be the same length');
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * @param {number[]} queryEmbedding
 * @param {Array<{embedding: number[]}>} chunks
 * @param {number} k
 * @returns chunks (with a `score` field) sorted by similarity, top k
 */
export function topKChunks(queryEmbedding, chunks, k = 5) {
  return chunks
    .map((chunk) => ({ ...chunk, score: cosineSimilarity(queryEmbedding, chunk.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
