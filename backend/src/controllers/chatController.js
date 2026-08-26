import { Repo } from '../models/Repo.js';
import { Chunk } from '../models/Chunk.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { embedText } from '../services/embeddingService.js';
import { topKChunks } from '../services/vectorSearchService.js';
import { generateAnswer } from '../services/llmService.js';

const TOP_K = 5;

export const askQuestion = asyncHandler(async (req, res) => {
  const { question } = req.body;
  if (!question || !question.trim()) {
    throw new ApiError(400, 'question is required');
  }

  const repo = await Repo.findOne({ _id: req.params.repoId, owner: req.user.id });
  if (!repo) {
    throw new ApiError(404, 'Repo not found');
  }
  if (repo.status !== 'ready') {
    throw new ApiError(409, `Repo is not ready yet (status: ${repo.status})`);
  }

  // Brute-force retrieval: pull every chunk for this repo and rank in
  // Node - see vectorSearchService for the documented Atlas upgrade path.
  const chunks = await Chunk.find({ repoId: repo._id }).lean();
  if (chunks.length === 0) {
    throw new ApiError(409, 'Repo has no indexed chunks');
  }

  const queryEmbedding = await embedText(question);
  const topChunks = topKChunks(queryEmbedding, chunks, TOP_K);

  const { answer, sources } = await generateAnswer(question, topChunks);

  res.json({ answer, sources });
});
