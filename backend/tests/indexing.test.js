import { describe, it, expect } from 'vitest';
import { mapWithConcurrency } from '../src/services/indexingService.js';
import { parseDemo, serializeDemo } from '../src/services/demoService.js';

describe('mapWithConcurrency', () => {
  it('keeps the order and never runs more than the limit at once', async () => {
    let running = 0;
    let peak = 0;
    const result = await mapWithConcurrency([30, 5, 20, 1, 10], 2, async (ms) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, ms));
      running -= 1;
      return ms * 2;
    });
    expect(result).toEqual([60, 10, 40, 2, 20]);
    expect(peak).toBe(2);
  });
});

describe('demo index', () => {
  it('survives a round trip and is marked ready', () => {
    const json = serializeDemo({
      repo: { githubOwner: 'o', githubRepo: 'r', fileCount: 1 },
      chunks: [{ filePath: 'a.js', startLine: 1, endLine: 2, content: 'x', embedding: [0.5, -0.25] }],
    });
    const demo = parseDemo(json);
    expect(demo.repo).toMatchObject({ _id: 'demo', isDemo: true, status: 'ready', chunkCount: 1 });
    expect(Array.from(demo.chunks[0].embedding)).toEqual([0.5, -0.25]);
  });
});
