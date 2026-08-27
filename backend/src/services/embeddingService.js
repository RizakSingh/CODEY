/**
 * Wraps @xenova/transformers to run all-MiniLM-L6-v2 locally, on CPU, inside
 * this Node process. No API key, no per-call cost, no rate limit - this is
 * the design choice that keeps the whole RAG pipeline free at any volume.
 *
 * The model (~90MB) is downloaded once from the Hugging Face hub on first
 * use and cached on disk; every call after that is a local inference.
 */
import { pipeline } from '@xenova/transformers';

let extractorPromise = null;

function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  }
  return extractorPromise;
}

export async function embedText(text) {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

export async function embedBatch(texts) {
  const extractor = await getExtractor();
  const results = [];
  // Sequential on purpose: this runs on CPU, so concurrent calls would just
  // contend for the same core rather than speeding anything up.
  for (const text of texts) {
    const output = await extractor(text, { pooling: 'mean', normalize: true });
    results.push(Array.from(output.data));
  }
  return results;
}
