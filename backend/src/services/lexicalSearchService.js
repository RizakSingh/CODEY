/**
 * Keyword ranking (BM25) over a repo's chunks. Needs no embeddings, so a repo
 * can be chatted with as soon as its files are read, while the slow part
 * (embedding every chunk on CPU) finishes in the background.
 *
 * Pure functions - fully unit-testable.
 */
const K1 = 1.2;
const B = 0.75;
// A word in the path ("auth" in authController.js) says more about what a
// chunk is for than one mention in its body.
const PATH_WEIGHT = 3;

const STOP_WORDS = new Set(
  ('a an and are as at be by can do does for from how i in is it its me of on or that the this to ' +
    'was what when where which who why will with work works you your repo code codebase file files').split(' ')
);

/** Lowercased words, with camelCase and snake_case names split into parts too. */
export function tokenize(text) {
  const tokens = [];
  for (const word of text.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []) {
    const lower = word.toLowerCase();
    if (lower.length < 2 || STOP_WORDS.has(lower)) continue;
    tokens.push(lower);
    const parts = word.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+/g) ?? [];
    if (parts.length > 1) {
      for (const part of parts) {
        const p = part.toLowerCase();
        if (p.length > 1 && !STOP_WORDS.has(p)) tokens.push(p);
      }
    }
  }
  return tokens;
}

/** @returns chunks with at least one matching word, best first, each with a `score` */
export function rankByKeywords(question, chunks) {
  const terms = [...new Set(tokenize(question))];
  if (terms.length === 0 || chunks.length === 0) return [];
  const wanted = new Set(terms);

  let totalLength = 0;
  const docFrequency = new Map();
  const docs = chunks.map((chunk) => {
    const counts = new Map();
    const count = (token, weight) => {
      if (wanted.has(token)) counts.set(token, (counts.get(token) ?? 0) + weight);
    };
    const body = tokenize(chunk.content);
    for (const token of body) count(token, 1);
    for (const token of tokenize(chunk.filePath)) count(token, PATH_WEIGHT);
    for (const token of counts.keys()) docFrequency.set(token, (docFrequency.get(token) ?? 0) + 1);
    totalLength += body.length;
    return { chunk, counts, length: body.length };
  });
  const averageLength = totalLength / docs.length || 1;

  const ranked = [];
  for (const { chunk, counts, length } of docs) {
    let score = 0;
    for (const [token, frequency] of counts) {
      const df = docFrequency.get(token);
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      score += (idf * frequency * (K1 + 1)) / (frequency + K1 * (1 - B + (B * length) / averageLength));
    }
    if (score > 0) ranked.push({ ...chunk, score });
  }
  return ranked.sort((a, b) => b.score - a.score);
}
