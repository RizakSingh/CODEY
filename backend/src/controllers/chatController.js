import { Repo } from '../models/Repo.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { embedText } from '../services/embeddingService.js';
import { retrieveChunks } from '../services/retrievalService.js';
import { loadChunks } from '../services/chunkStore.js';
import { DEMO_REPO_ID, getDemo } from '../services/demoService.js';
import { generateAnswer } from '../services/llmService.js';
import { logger } from '../utils/logger.js';

const TOP_K = 5;
// Right after the server wakes up, the embedding model can still be loading.
// Rather than make the user wait for it, answer from keyword search.
const QUESTION_EMBEDDING_TIMEOUT_MS = 5000;

async function embedQuestion(question) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), QUESTION_EMBEDDING_TIMEOUT_MS);
  });
  const embedding = embedText(question).catch((err) => {
    logger.error('Could not embed the question:', err.message);
    return null;
  });
  try {
    return await Promise.race([embedding, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function findRepoChunks(repoId, userId) {
  if (repoId === DEMO_REPO_ID) {
    const demo = getDemo();
    if (!demo) throw new ApiError(404, 'Repo not found');
    return demo.chunks;
  }
  const repo = await Repo.findOne({ _id: repoId, owner: userId });
  if (!repo) {
    throw new ApiError(404, 'Repo not found');
  }
  if (repo.status !== 'ready') {
    throw new ApiError(409, `Repo is not ready yet (status: ${repo.status})`);
  }
  // Brute-force retrieval: take every chunk of this repo and rank in Node -
  // see vectorSearchService for the documented Atlas upgrade path.
  const chunks = await loadChunks(repo);
  if (chunks.length === 0) {
    throw new ApiError(409, 'Repo has no indexed chunks');
  }
  return chunks;
}

export const askQuestion = asyncHandler(async (req, res) => {
  const { question } = req.body;
  if (!question || !question.trim()) {
    throw new ApiError(400, 'question is required');
  }

  const [chunks, questionEmbedding] = await Promise.all([
    findRepoChunks(req.params.repoId, req.user.id),
    embedQuestion(question),
  ]);
  const topChunks = retrieveChunks(question, questionEmbedding, chunks, TOP_K);

  const { answer, sources } = await generateAnswer(question, topChunks);

  res.json({ answer, sources });
});
