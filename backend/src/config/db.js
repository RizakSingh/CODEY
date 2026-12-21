import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

const RETRY_DELAY_MS = 15000;

function redact(uri) {
  // Never log credentials: mongodb+srv://user:pass@host -> mongodb+srv://***@host
  return uri.replace(/\/\/[^@/]*@/, '//***@');
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/codebase_chat';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  logger.info(`MongoDB connected: ${redact(uri)}`);
}

/**
 * Keeps trying to connect in the background instead of crashing the process.
 * A paused or unreachable database (e.g. an Atlas M0 cluster auto-paused for
 * inactivity) used to make server.js exit(1), which Render restarts in a loop.
 */
export async function connectDBWithRetry() {
  for (;;) {
    try {
      await connectDB();
      return;
    } catch (err) {
      logger.error(`MongoDB connection failed, retrying in ${RETRY_DELAY_MS / 1000}s:`, err.message);
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
}

/** True when the connection is up and the server answers a ping. */
export async function isDBHealthy() {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
