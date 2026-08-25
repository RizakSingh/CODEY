import { Router } from 'express';
import { createRepo, listRepos, getRepo } from '../controllers/repoController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { indexingLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.use(requireAuth);
router.post('/', indexingLimiter, createRepo);
router.get('/', listRepos);
router.get('/:id', getRepo);

export default router;
