/**
 * Builds demo/index.json: Codey's own source, chunked and embedded, so every
 * new account has a repo to chat with right away. Runs in the Docker build,
 * which also leaves the embedding model in MODEL_CACHE_DIR for the server.
 *
 * The source comes from GitHub because the Docker build only sees backend/.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chunkFile } from '../src/services/chunkingService.js';
import { embedBatch } from '../src/services/embeddingService.js';
import { shouldSkipPath } from '../src/services/githubService.js';
import { hashContent } from '../src/services/indexingService.js';
import { serializeDemo } from '../src/services/demoService.js';

const OWNER = 'RizakSingh';
const REPO = 'CODEY';
const REF = process.env.DEMO_REF || 'main';
const MAX_FILE_BYTES = 100_000;

async function downloadSource() {
  if (process.env.DEMO_SOURCE_DIR) return process.env.DEMO_SOURCE_DIR;
  const url = `https://codeload.github.com/${OWNER}/${REPO}/tar.gz/${REF}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Could not download ${url}: ${response.status}`);
  const dir = mkdtempSync(path.join(tmpdir(), 'demo-'));
  const archive = path.join(dir, 'source.tar.gz');
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
  const source = path.join(dir, 'source');
  mkdirSync(source);
  execFileSync('tar', ['-xzf', archive, '-C', source, '--strip-components=1']);
  return source;
}

const root = await downloadSource();
const files = readdirSync(root, { recursive: true })
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => !shouldSkipPath(file))
  .filter((file) => {
    const stat = statSync(path.join(root, file));
    return stat.isFile() && stat.size > 0 && stat.size <= MAX_FILE_BYTES;
  })
  .sort();

const chunks = files.flatMap((file) => {
  const content = readFileSync(path.join(root, file), 'utf8');
  return content.includes('\0') ? [] : chunkFile(file, content);
});
if (chunks.length === 0) throw new Error(`No source files found in ${root}`);

const startedAt = Date.now();
const embeddings = await embedBatch(chunks.map((c) => c.content));

const outDir = new URL('../demo/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(
  new URL('index.json', outDir),
  serializeDemo({
    repo: {
      url: `https://github.com/${OWNER}/${REPO}`,
      githubOwner: OWNER,
      githubRepo: REPO,
      fileCount: files.length,
    },
    chunks: chunks.map((c, i) => ({ ...c, contentHash: hashContent(c.content), embedding: embeddings[i] })),
  })
);
console.log(`Demo index: ${files.length} files, ${chunks.length} chunks, embedded in ${Date.now() - startedAt} ms`);
