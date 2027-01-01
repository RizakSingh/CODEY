import { describe, it, expect } from 'vitest';
import { tokenize, rankByKeywords } from '../src/services/lexicalSearchService.js';

const chunk = (filePath, content) => ({ filePath, startLine: 1, endLine: 5, content });

describe('tokenize', () => {
  it('splits camelCase and snake_case but keeps the whole name', () => {
    expect(tokenize('embedText MAX_BYTES')).toEqual(['embedtext', 'embed', 'text', 'max', 'bytes']);
  });

  it('drops filler words', () => {
    expect(tokenize('How does login work in this repo?')).toEqual(['login']);
  });
});

describe('rankByKeywords', () => {
  const chunks = [
    chunk('src/styles.css', '.button { color: red }'),
    chunk('src/routes/index.js', 'router.post("/login", login)'),
    chunk('src/pages/Login.jsx', 'export default function Login() { const { login } = useAuth(); }'),
  ];

  it('puts the file named after the topic first and leaves out non-matches', () => {
    const ranked = rankByKeywords('How does login work?', chunks);
    expect(ranked.map((c) => c.filePath)).toEqual(['src/pages/Login.jsx', 'src/routes/index.js']);
  });

  it('prefers rare words over common ones', () => {
    const ranked = rankByKeywords('token refresh', [
      chunk('a.js', 'token token token'),
      chunk('b.js', 'token'),
      chunk('c.js', 'refresh'),
      chunk('d.js', 'token'),
    ]);
    expect(ranked[0].filePath).toBe('c.js');
  });

  it('returns nothing for a question with no usable words', () => {
    expect(rankByKeywords('what is this?', chunks)).toEqual([]);
    expect(rankByKeywords('login', [])).toEqual([]);
  });
});
