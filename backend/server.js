import 'dotenv/config';
import { createApp } from './src/app.js';
import { connectDBWithRetry } from './src/config/db.js';
import { logger } from './src/utils/logger.js';

const PORT = process.env.PORT || 5000;

// Start serving right away so the host sees a live process, then connect to
// MongoDB in the background. /health reports 503 until the database is up.
const app = createApp();
app.listen(PORT, () => logger.info(`Codebase Chat API listening on port ${PORT}`));
connectDBWithRetry();
