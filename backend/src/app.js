import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import repoRoutes from './routes/repoRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { isDBHealthy } from './config/db.js';
import { getDemo } from './services/demoService.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
  app.use(express.json({ limit: '1mb' }));

  // Checks the database too, so uptime monitors see a real outage, and the
  // regular ping counts as activity for free-tier databases that pause when idle.
  app.get('/health', async (req, res) => {
    const db = await isDBHealthy();
    res.status(db ? 200 : 503).json({
      ok: db,
      db: db ? 'up' : 'down',
      demo: getDemo() ? 'ready' : 'missing',
      commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/repos', repoRoutes);
  app.use('/api/chat', chatRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
