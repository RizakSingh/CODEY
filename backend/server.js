import 'dotenv/config';
import { createApp } from './src/app.js';
import { connectDB } from './src/config/db.js';
import { logger } from './src/utils/logger.js';

const PORT = process.env.PORT || 5000;
ffjfff
async function start() {
  await connectDB();
  const app = createApp();
  app.listen(PORT, () => logger.info(`Codebase Chat API listening on port ${PORT}`));
}

start().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});
