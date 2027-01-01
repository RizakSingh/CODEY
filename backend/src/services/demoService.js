/**
 * The demo repo: Codey's own source, chunked and embedded while the Docker
 * image is built (scripts/build-demo-index.js) and served from memory. Every
 * account sees it, and it is ready the moment someone signs up.
 */
import { readFileSync } from 'node:fs';
import { logger } from '../utils/logger.js';

export const DEMO_REPO_ID = 'demo';
const INDEX_FILE = new URL('../../demo/index.json', import.meta.url);

const encode = (vector) => Buffer.from(Float32Array.from(vector).buffer).toString('base64');
function decode(base64) {
  const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
  return new Float32Array(bytes.buffer);
}

/** Embeddings as base64 floats: a quarter of the size of JSON numbers. */
export function serializeDemo({ repo, chunks }) {
  return JSON.stringify({ repo, chunks: chunks.map((c) => ({ ...c, embedding: encode(c.embedding) })) });
}

export function parseDemo(json) {
  const { repo, chunks } = JSON.parse(json);
  return {
    repo: { ...repo, _id: DEMO_REPO_ID, isDemo: true, status: 'ready', chunkCount: chunks.length },
    chunks: chunks.map((c) => ({ ...c, embedding: decode(c.embedding) })),
  };
}

let demo;
/** @returns {{repo: object, chunks: object[]} | null} null when no index was built (e.g. local dev) */
export function getDemo() {
  if (demo === undefined) {
    try {
      demo = parseDemo(readFileSync(INDEX_FILE, 'utf8'));
      logger.info(`Demo repo loaded: ${demo.chunks.length} chunks`);
    } catch (err) {
      demo = null;
      logger.warn(`No demo repo (${err.code ?? err.message}) - run "npm run build:demo" to create one`);
    }
  }
  return demo;
}
