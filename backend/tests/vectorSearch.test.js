import { describe, it, expect } from 'vitest';
import { cosineSimilarity, topKChunks } from '../src/services/vectorSearchService.js';

describe('cosineSimilarity', () => {
  it('returns 1.0 for identical vectors', () => {
    const v = [0.5, 0.2, -0.1, 0.9];
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0, 10);
  });

  it('returns 0 for orthogonal vectors', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 10);
  });

  it('returns -1.0 for opposite vectors', () => {
    expect(cosineSimilarity([1, 2, 3], [-1, -2, -3])).toBeCloseTo(-1.0, 10);
  });

  it('returns 0 when either vector is all zeros, avoiding division by zero', () => {
    expect(cosineSimilarity([0, 0, 0], [1, 2, 3])).toBe(0);
  });

  it('throws on mismatched vector lengths', () => {
    expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow();
  });
});

describe('topKChunks', () => {
  const chunks = [
    { filePath: 'a.js', embedding: [1, 0, 0] }, // identical to query
    { filePath: 'b.js', embedding: [0, 1, 0] }, // orthogonal
    { filePath: 'c.js', embedding: [0.9, 0.1, 0] }, // close
    { filePath: 'd.js', embedding: [-1, 0, 0] }, // opposite
  ];
  const query = [1, 0, 0];

  it('ranks the most similar chunks first', () => {
    const results = topKChunks(query, chunks, 4);
    expect(results.map((r) => r.filePath)).toEqual(['a.js', 'c.js', 'b.js', 'd.js']);
  });

  it('attaches a score field to each result', () => {
    const results = topKChunks(query, chunks, 1);
    expect(results[0].filePath).toBe('a.js');
    expect(results[0].score).toBeCloseTo(1.0, 10);
  });

  it('respects the k limit', () => {
    const results = topKChunks(query, chunks, 2);
    expect(results).toHaveLength(2);
  });
});
