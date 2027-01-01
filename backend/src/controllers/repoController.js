import { Repo } from '../models/Repo.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseGithubUrl } from '../services/githubService.js';
import { startIndexing } from '../services/indexingService.js';
import { DEMO_REPO_ID, getDemo } from '../services/demoService.js';

export const createRepo = asyncHandler(async (req, res) => {
  const { url } = req.body;
  if (!url) {
    throw new ApiError(400, 'url is required');
  }

  const { owner, repo } = parseGithubUrl(url);

  const existing = await Repo.findOne({ owner: req.user.id, githubOwner: owner, githubRepo: repo });
  if (existing) {
    // Submitting a failed repo again is how a user retries it.
    if (existing.status === 'failed') {
      existing.status = 'pending';
      existing.error = null;
      await existing.save();
      startIndexing(existing);
    }
    return res.status(200).json({ repo: existing });
  }

  const repoDoc = await Repo.create({
    owner: req.user.id,
    url,
    githubOwner: owner,
    githubRepo: repo,
    status: 'pending',
  });

  // Runs in the background: the request returns right away and the frontend
  // polls for progress.
  startIndexing(repoDoc);

  res.status(202).json({ repo: repoDoc });
});

export const listRepos = asyncHandler(async (req, res) => {
  const repos = await Repo.find({ owner: req.user.id }).sort({ createdAt: -1 });
  const demo = getDemo();
  res.json({ repos: demo ? [demo.repo, ...repos] : repos });
});

export const getRepo = asyncHandler(async (req, res) => {
  const isDemo = req.params.id === DEMO_REPO_ID;
  const repo = isDemo
    ? getDemo()?.repo
    : await Repo.findOne({ _id: req.params.id, owner: req.user.id });
  if (!repo) {
    throw new ApiError(404, 'Repo not found');
  }
  res.json({ repo });
});
