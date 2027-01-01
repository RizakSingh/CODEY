import { describe, it, expect } from 'vitest';
import { retrieveChunks } from '../src/services/retrievalService.js';

const chunk = (filePath, content, embedding) => ({ filePath, startLine: 1, endLine: 2, content, embedding });

describe('retrieveChunks', () => {
  it('uses only cosine similarity once every chunk is embedded', () => {
    const chunks = [chunk('login.js', 'login', [0, 1]), chunk('other.js', 'nothing', [1, 0])];
    const [best] = retrieveChunks('login', [1, 0], chunks, 1);
    expect(best.filePath).toBe('other.js');
    expect(best.score).toBeCloseTo(1);
  });

  it('works from keywords before any chunk is embedded', () => {
    const chunks = [chunk('a.js', 'nothing'), chunk('login.js', 'login')];
    expect(retrieveChunks('login', [1, 0], chunks, 5).map((c) => c.filePath)).toEqual(['login.js']);
  });

  it('works from keywords when the question could not be embedded', () => {
    const chunks = [chunk('a.js', 'nothing', [1, 0]), chunk('login.js', 'login', [0, 1])];
    expect(retrieveChunks('login', null, chunks, 5)[0].filePath).toBe('login.js');
  });

  it('merges both rankings while embedding is in progress', () => {
    const chunks = [
      chunk('semantic.js', 'nothing', [1, 0]),
      chunk('both.js', 'login', [0.9, 0.1]),
      chunk('keyword.js', 'login page'),
    ];
    const result = retrieveChunks('login', [1, 0], chunks, 3).map((c) => c.filePath);
    expect(result[0]).toBe('both.js');
    expect(result).toHaveLength(3);
  });

  it('falls back to the README when nothing matches', () => {
    const chunks = [chunk('src/a.js', 'x'), chunk('README.md', 'Codey')];
    expect(retrieveChunks('what is this?', null, chunks, 1)[0].filePath).toBe('README.md');
  });
});
