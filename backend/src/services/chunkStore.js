/**
 * Loads a repo's chunks for retrieval. Repos whose embeddings are finished are
 * kept in memory, so follow-up questions skip re-reading every vector from
 * MongoDB. Bounded by total chunks to fit a 512 MB server.
 */
import { Chunk } from '../models/Chunk.js';

const MAX_CACHED_CHUNKS = 5000; // roughly 3 KB each
const cache = new Map(); // repoId -> chunks, least recently used first

export async function loadChunks(repo) {
  const key = String(repo._id);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  const docs = await Chunk.find(
    { repoId: repo._id },
    { _id: 0, filePath: 1, startLine: 1, endLine: 1, content: 1, embedding: 1 }
  ).lean();
  const chunks = docs.map((d) => ({
    ...d,
    embedding: d.embedding?.length ? Float32Array.from(d.embedding) : undefined,
  }));

  if (chunks.length > 0 && chunks.length <= MAX_CACHED_CHUNKS && chunks.every((c) => c.embedding)) {
    cache.set(key, chunks);
    let total = [...cache.values()].reduce((sum, c) => sum + c.length, 0);
    for (const [oldKey, old] of cache) {
      if (total <= MAX_CACHED_CHUNKS) break;
      cache.delete(oldKey);
      total -= old.length;
    }
  }
  return chunks;
}

export const forgetChunks = (repoId) => cache.delete(String(repoId));
