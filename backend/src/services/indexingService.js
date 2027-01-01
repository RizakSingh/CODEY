/**
 * Indexes a repo in two stages:
 *
 * 1. Read: fetch and chunk every file, store the text, mark the repo "ready".
 *    This takes seconds, and chat already works through keyword search.
 * 2. Embed: add a vector to each chunk in the background. Chat switches to
 *    semantic search once every chunk has one.
 *
 * Both stages record progress in the database, so the UI can show it and a
 * job cut short by a server restart is picked up again (resumeStalledJobs).
 */
import { createHash } from 'node:crypto';
import { Repo } from '../models/Repo.js';
import { Chunk } from '../models/Chunk.js';
import { listIndexableFiles, fetchRawFile } from './githubService.js';
import { chunkFile } from './chunkingService.js';
import { embedBatch } from './embeddingService.js';
import { forgetChunks } from './chunkStore.js';
import { getDemo } from './demoService.js';
import { logger } from '../utils/logger.js';

const INDEXING_LIMITS = {
  maxFiles: Number(process.env.MAX_FILES_PER_REPO) || 200,
  maxTotalBytes: Number(process.env.MAX_TOTAL_BYTES_PER_REPO) || 5_000_000,
  maxFileBytes: Number(process.env.MAX_FILE_BYTES) || 100_000,
};
const FETCH_CONCURRENCY = 8;
const INSERT_BATCH = 100;
const EMBED_BATCH = 8;
const PROGRESS_INTERVAL_MS = 500;
// A running job touches its repo every few seconds. One that has been quiet
// this long belongs to a server that is gone.
const STALLED_AFTER_MS = 2 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 1000;

const activeJobs = new Set();

export const hashContent = (content) => createHash('sha256').update(content).digest('hex');

/** Runs `task` over `items`, at most `limit` at a time, keeping their order. */
export async function mapWithConcurrency(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}

/** Starts (or restarts) a job unless this server is already running it. */
export function startIndexing(repo) {
  const key = String(repo._id);
  if (activeJobs.has(key)) return;
  activeJobs.add(key);
  runIndexing(repo)
    .catch((err) => logger.error(`Indexing job for ${key} crashed:`, err.message))
    .finally(() => activeJobs.delete(key));
}

async function runIndexing(repo) {
  const name = `${repo.githubOwner}/${repo.githubRepo}`;
  if (repo.status !== 'ready') {
    try {
      await readStage(repo._id, repo.githubOwner, repo.githubRepo);
    } catch (err) {
      logger.error(`Indexing ${name} failed:`, err.message);
      await Repo.findByIdAndUpdate(repo._id, { status: 'failed', error: err.message });
      return;
    }
  }
  try {
    await embedStage(repo._id, name);
  } catch (err) {
    // The repo stays usable through keyword search, and the sweep retries.
    logger.error(`Embedding ${name} stopped:`, err.message);
  }
}

async function readStage(repoId, owner, name) {
  const startedAt = Date.now();
  await Repo.findByIdAndUpdate(repoId, {
    status: 'indexing',
    error: null,
    filesDone: 0,
    filesTotal: 0,
  });
  // Leftovers of an attempt that was cut short.
  await Chunk.deleteMany({ repoId });
  forgetChunks(repoId);

  const { branch, files } = await listIndexableFiles(owner, name, INDEXING_LIMITS);
  await Repo.findByIdAndUpdate(repoId, { filesTotal: files.length });
  logger.info(`Indexing ${owner}/${name}: ${files.length} files selected`);

  let filesDone = 0;
  let reportedAt = Date.now();
  const perFile = await mapWithConcurrency(files, FETCH_CONCURRENCY, async (file) => {
    const content = await fetchRawFile(owner, name, branch, file.path);
    filesDone += 1;
    if (Date.now() - reportedAt > PROGRESS_INTERVAL_MS) {
      reportedAt = Date.now();
      await Repo.updateOne({ _id: repoId }, { filesDone });
    }
    return content ? chunkFile(file.path, content) : [];
  });

  const chunks = perFile.flat().map((chunk) => ({ ...chunk, contentHash: hashContent(chunk.content) }));
  if (chunks.length === 0) {
    throw new Error(
      `No files could be indexed out of ${files.length} candidates - the repo may be private, empty, or its default files may not be fetchable`
    );
  }

  for (let i = 0; i < chunks.length; i += INSERT_BATCH) {
    await Chunk.insertMany(chunks.slice(i, i + INSERT_BATCH).map((chunk) => ({ repoId, ...chunk })));
  }
  await Repo.findByIdAndUpdate(repoId, {
    status: 'ready',
    filesDone: files.length,
    fileCount: files.length,
    chunkCount: chunks.length,
    embeddedCount: 0,
  });
  logger.info(
    `Indexing ${owner}/${name}: ready to chat in ${Date.now() - startedAt} ms, ${chunks.length} chunks to embed`
  );
}

/** Vectors already computed for the same text: in the demo repo, or any earlier repo. */
async function findKnownVectors(hashes) {
  const known = new Map();
  const wanted = new Set(hashes);
  for (const chunk of getDemo()?.chunks ?? []) {
    if (wanted.has(chunk.contentHash)) known.set(chunk.contentHash, Array.from(chunk.embedding));
  }
  const missing = [...wanted].filter((hash) => !known.has(hash));
  if (missing.length > 0) {
    const docs = await Chunk.find(
      { contentHash: { $in: missing }, embedding: { $exists: true } },
      { contentHash: 1, embedding: 1 }
    ).lean();
    for (const doc of docs) known.set(doc.contentHash, doc.embedding);
  }
  return known;
}

async function embedStage(repoId, name) {
  const startedAt = Date.now();
  const pending = await Chunk.find(
    { repoId, embedding: { $exists: false } },
    { content: 1, contentHash: 1 }
  ).lean();
  const total = await Chunk.countDocuments({ repoId });
  let embedded = total - pending.length;

  const save = async (chunks, vectorOf) => {
    if (chunks.length === 0) return;
    await Chunk.bulkWrite(
      chunks.map((chunk, i) => ({
        updateOne: { filter: { _id: chunk._id }, update: { $set: { embedding: vectorOf(chunk, i) } } },
      }))
    );
    embedded += chunks.length;
    await Repo.updateOne({ _id: repoId }, { embeddedCount: embedded });
  };

  const todo = [];
  for (let i = 0; i < pending.length; i += INSERT_BATCH) {
    const batch = pending.slice(i, i + INSERT_BATCH);
    const known = await findKnownVectors(batch.map((c) => c.contentHash));
    await save(batch.filter((c) => known.has(c.contentHash)), (c) => known.get(c.contentHash));
    todo.push(...batch.filter((c) => !known.has(c.contentHash)));
  }

  for (let i = 0; i < todo.length; i += EMBED_BATCH) {
    const batch = todo.slice(i, i + EMBED_BATCH);
    const vectors = await embedBatch(batch.map((c) => c.content));
    await save(batch, (_, j) => vectors[j]);
  }

  await Repo.updateOne({ _id: repoId }, { embeddedCount: total });
  logger.info(
    `Embedding ${name} complete: ${todo.length} computed, ${pending.length - todo.length} reused, ${Date.now() - startedAt} ms`
  );
}

/** Picks up jobs that a restart (deploy, crash, free-tier sleep) left behind. */
export async function resumeStalledJobs() {
  const repos = await Repo.find({
    updatedAt: { $lt: new Date(Date.now() - STALLED_AFTER_MS) },
    $or: [
      { status: { $in: ['pending', 'indexing'] } },
      { status: 'ready', $expr: { $lt: ['$embeddedCount', '$chunkCount'] }, embeddedCount: { $type: 'number' } },
    ],
  });
  for (const repo of repos) {
    if (activeJobs.has(String(repo._id))) continue;
    logger.info(`Resuming ${repo.githubOwner}/${repo.githubRepo} (${repo.status})`);
    startIndexing(repo);
  }
}

export function startJobSweeper() {
  const sweep = () =>
    resumeStalledJobs().catch((err) => logger.error('Could not check for stalled jobs:', err.message));
  sweep();
  setInterval(sweep, SWEEP_INTERVAL_MS).unref();
}
