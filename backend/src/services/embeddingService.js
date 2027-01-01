/**
 * Local, free embeddings: all-MiniLM-L6-v2 on CPU, in a worker thread (see
 * embeddingWorker.js). No API key, no per-call cost, no rate limit.
 *
 * Texts are embedded one at a time. Questions jump ahead of background
 * indexing, so a chat never waits for more than the chunk in progress.
 */
import { Worker } from 'node:worker_threads';

const urgent = [];
const background = [];
let worker = null;
let current = null;
let nextId = 1;

function startWorker() {
  worker = new Worker(new URL('./embeddingWorker.js', import.meta.url));
  worker.on('message', ({ id, vector, error }) => {
    if (!current || current.id !== id) return;
    const job = current;
    current = null;
    if (error) job.reject(new Error(error));
    else job.resolve(vector);
    runNext();
  });
  const onGone = (err) => {
    // A crashed worker fails only the text it was on; the rest get a new one.
    worker = null;
    const job = current;
    current = null;
    job?.reject(err instanceof Error ? err : new Error('Embedding worker stopped'));
    runNext();
  };
  worker.once('error', onGone);
  worker.once('exit', (code) => {
    if (worker && code !== 0) onGone();
  });
}

function runNext() {
  if (current) return;
  current = urgent.shift() ?? background.shift() ?? null;
  if (!current) {
    worker?.unref(); // idle: don't keep scripts and tests alive
    return;
  }
  if (!worker) startWorker();
  worker.ref();
  worker.postMessage({ id: current.id, text: current.text });
}

function enqueue(queue, text) {
  return new Promise((resolve, reject) => {
    queue.push({ id: nextId++, text, resolve, reject });
    runNext();
  });
}

/** Loads the model ahead of the first question. */
export const warmUp = () => enqueue(urgent, null);

/** Embeds a user's question, ahead of any background work. */
export const embedText = (text) => enqueue(urgent, text);

/** Embeds chunks in the background. */
export const embedBatch = (texts) => Promise.all(texts.map((text) => enqueue(background, text)));
