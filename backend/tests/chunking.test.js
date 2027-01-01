import { describe, it, expect } from 'vitest';
import { chunkContent, chunkFile } from '../src/services/chunkingService.js';

function linesOf(n) {
  return Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n');
}

describe('chunkContent', () => {
  it('returns a single chunk for a file shorter than one window', () => {
    const content = linesOf(10);
    const chunks = chunkContent(content, { windowSize: 40, overlap: 5 });

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({ startLine: 1, endLine: 10, content });
  });

  it('returns an empty array for empty content', () => {
    expect(chunkContent('')).toEqual([]);
  });

  it('produces correct boundaries and overlap across multiple windows', () => {
    const content = linesOf(100);
    const chunks = chunkContent(content, { windowSize: 40, overlap: 5 });

    // step = 35, so windows start at 1, 36, 71
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toMatchObject({ startLine: 1, endLine: 40 });
    expect(chunks[1]).toMatchObject({ startLine: 36, endLine: 75 });
    expect(chunks[2]).toMatchObject({ startLine: 71, endLine: 100 });

    // consecutive chunks overlap by exactly `overlap` lines
    const firstChunkLines = chunks[0].content.split('\n');
    const secondChunkLines = chunks[1].content.split('\n');
    expect(firstChunkLines.slice(-5)).toEqual(secondChunkLines.slice(0, 5));
  });

  it('ends exactly on the last line with no dangling empty chunk', () => {
    const content = linesOf(80); // exactly 2 windows at step 35: 1-40, 36-75, 71-80
    const chunks = chunkContent(content, { windowSize: 40, overlap: 5 });
    const last = chunks[chunks.length - 1];
    expect(last.endLine).toBe(80);
  });

  it('does not count the final newline as an extra line', () => {
    const chunks = chunkContent('a\nb\n');
    expect(chunks).toEqual([{ startLine: 1, endLine: 2, content: 'a\nb' }]);
  });

  it('normalises Windows line endings', () => {
    const chunks = chunkContent('a\r\nb\r\nc');
    expect(chunks).toEqual([{ startLine: 1, endLine: 3, content: 'a\nb\nc' }]);
  });

  it('returns an empty array for a file that is only a newline', () => {
    expect(chunkContent('\n')).toEqual([]);
  });

  it('throws if overlap is not smaller than windowSize', () => {
    expect(() => chunkContent(linesOf(10), { windowSize: 10, overlap: 10 })).toThrow();
  });
});

describe('chunkFile', () => {
  it('attaches the file path to every chunk', () => {
    const chunks = chunkFile('src/index.js', linesOf(5));
    expect(chunks).toHaveLength(1);
    expect(chunks[0].filePath).toBe('src/index.js');
  });
});
