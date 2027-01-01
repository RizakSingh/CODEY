/**
 * Splits file content into overlapping line-window chunks rather than fixed
 * character windows, so a chunk boundary is much less likely to land in the
 * middle of a function or block - see README "Why this design".
 *
 * Pure function, no external dependencies - fully unit-testable.
 */
const DEFAULT_WINDOW_SIZE = 40;
const DEFAULT_OVERLAP = 5;

export function chunkContent(content, { windowSize = DEFAULT_WINDOW_SIZE, overlap = DEFAULT_OVERLAP } = {}) {
  if (overlap >= windowSize) {
    throw new Error('overlap must be smaller than windowSize');
  }

  // Normalise Windows line endings, and ignore the final newline most files
  // end with, so line numbers in citations match what an editor shows.
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  if (lines.length === 1 && lines[0] === '') {
    return [];
  }

  const step = windowSize - overlap;
  const chunks = [];

  for (let start = 0; start < lines.length; start += step) {
    const end = Math.min(start + windowSize, lines.length);
    chunks.push({
      startLine: start + 1, // 1-indexed, inclusive
      endLine: end, // 1-indexed, inclusive
      content: lines.slice(start, end).join('\n'),
    });
    if (end === lines.length) break;
  }

  return chunks;
}

export function chunkFile(filePath, content, options = {}) {
  return chunkContent(content, options).map((chunk) => ({ filePath, ...chunk }));
}
