import { Repo } from '../models/Repo.js';
import { Chunk } from '../models/Chunk.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseGithubUrl, listIndexableFiles, fetchRawFile } from '../services/githubService.js';
import { chunkFile } from '../services/chunkingService.js';
import { embedBatch } from '../services/embeddingService.js';
import { logger } from '../utils/logger.js';

const INDEXING_LIMITS = {
  maxFiles: Number(process.env.MAX_FILES_PER_REPO) || 200,
  maxTotalBytes: Number(process.env.MAX_TOTAL_BYTES_PER_REPO) || 5_000_000,
  maxFileBytes: Number(process.env.MAX_FILE_BYTES) || 100_000,
};

// Indexing a repo can take from a few seconds to a couple of minutes
// (fetch + chunk + embed potentially hundreds of files), so the request
// that kicks it off returns immediately with status "pending" and this
// runs in the background; the frontend polls GET /api/repos/:id.
async function runIndexing(repoId, owner, repo) {
  try {
    await Repo.findByIdAndUpdate(repoId, { status: 'indexing' });

    const { branch, files } = await listIndexableFiles(owner, repo, INDEXING_LIMITS);
    logger.info(`Indexing ${owner}/${repo}: ${files.length} files selected`);

    let chunkCount = 0;
    for (const file of files) {
      const content = await fetchRawFile(owner, repo, branch, file.path);
      if (!content) continue;

      const chunks = chunkFile(file.path, content);
      if (chunks.length === 0) continue;

      const embeddings = await embedBatch(chunks.map((c) => c.content));
      const docs = chunks.map((chunk, i) => ({
        repoId,
        filePath: chunk.filePath,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        content: chunk.content,
        embedding: embeddings[i],
      }));

      await Chunk.insertMany(docs);
      chunkCount += docs.length;
    }

    if (chunkCount === 0) {
      throw new Error(
        `No files could be indexed out of ${files.length} candidates - the repo may be private, empty, or its default files may not be fetchable`
      );
    }

    await Repo.findByIdAndUpdate(repoId, {
      status: 'ready',
      fileCount: files.length,
      chunkCount,
    });
    logger.info(`Indexing ${owner}/${repo} complete: ${chunkCount} chunks`);
  } catch (err) {
    logger.error(`Indexing ${owner}/${repo} failed:`, err.message);
    await Repo.findByIdAndUpdate(repoId, { status: 'failed', error: err.message });
  }
}

export const createRepo = asyncHandler(async (req, res) => {
  const { url } = req.body;
  if (!url) {
    throw new ApiError(400, 'url is required');
  }

  const { owner, repo } = parseGithubUrl(url);

  const existing = await Repo.findOne({ owner: req.user.id, githubOwner: owner, githubRepo: repo });
  if (existing) {
    return res.status(200).json({ repo: existing });
  }

  const repoDoc = await Repo.create({
    owner: req.user.id,
    url,
    githubOwner: owner,
    githubRepo: repo,
    status: 'pending',
  });

  runIndexing(repoDoc._id, owner, repo);

  res.status(202).json({ repo: repoDoc });
});

export const listRepos = asyncHandler(async (req, res) => {
  const repos = await Repo.find({ owner: req.user.id }).sort({ createdAt: -1 });
  res.json({ repos });
});

export const getRepo = asyncHandler(async (req, res) => {
  const repo = await Repo.findOne({ _id: req.params.id, owner: req.user.id });
  if (!repo) {
    throw new ApiError(404, 'Repo not found');
  }
  res.json({ repo });
});
