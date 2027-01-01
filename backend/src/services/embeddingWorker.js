/**
 * Runs all-MiniLM-L6-v2 on its own thread. Inference in onnxruntime-node is
 * synchronous, so on the main thread it would freeze every other request
 * (logins, chat, status polling) for the whole time a repo is being embedded.
 */
import { parentPort } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import path from 'node:path';
import ort from 'onnxruntime-node';
import { AutoTokenizer, env, pipeline } from '@xenova/transformers';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
if (process.env.MODEL_CACHE_DIR) env.cacheDir = path.resolve(process.env.MODEL_CACHE_DIR);

async function loadModel() {
  const modelPath = path.join(env.cacheDir, MODEL, 'onnx', 'model_quantized.onnx');
  // The Docker image ships with the model. Anywhere else, let transformers.js
  // download it into the cache once.
  if (!existsSync(modelPath)) await pipeline('feature-extraction', MODEL);

  const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
  // One thread on purpose. By default onnxruntime starts a thread per visible
  // core, and those threads busy-wait. On a small container with a fraction of
  // a CPU that burns most of the quota. The session is opened by path because
  // onnxruntime-node 1.14 ignores these options when given a buffer, which is
  // what transformers.js does.
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  });
  return { tokenizer, session };
}

let modelPromise = null;
function getModel() {
  modelPromise ??= loadModel().catch((err) => {
    modelPromise = null; // let the next request try again
    throw err;
  });
  return modelPromise;
}

/** Mean-pooled, normalized embedding: same maths as the transformers.js pipeline. */
async function embed(text) {
  const { tokenizer, session } = await getModel();
  const encoded = tokenizer(text, { padding: true, truncation: true });
  const feeds = {};
  for (const name of session.inputNames) {
    feeds[name] = new ort.Tensor('int64', encoded[name].data, encoded[name].dims);
  }
  const { last_hidden_state: hidden } = await session.run(feeds);
  const [, tokens, dims] = hidden.dims;

  // A single text is never padded, so every token counts towards the mean.
  const vector = new Float64Array(dims);
  for (let t = 0; t < tokens; t++) {
    for (let d = 0; d < dims; d++) vector[d] += hidden.data[t * dims + d];
  }
  let norm = 0;
  for (let d = 0; d < dims; d++) {
    vector[d] /= tokens;
    norm += vector[d] * vector[d];
  }
  norm = Math.sqrt(norm) || 1;
  return Array.from(vector, (v) => Math.fround(v / norm));
}

parentPort.on('message', async ({ id, text }) => {
  try {
    if (text === null) await getModel();
    parentPort.postMessage({ id, vector: text === null ? null : await embed(text) });
  } catch (err) {
    parentPort.postMessage({ id, error: err.message });
  }
});
