import { Router } from 'express';
import { askQuestion } from '../controllers/chatController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { chatLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.use(requireAuth);
router.post('/:repoId', chatLimiter, askQuestion);

export default router;
