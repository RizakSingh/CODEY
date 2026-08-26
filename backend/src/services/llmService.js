/**
 * Sends the retrieved code chunks + the user's question to an LLM and gets
 * back a grounded answer. Supports two providers, chosen via AI_PROVIDER:
 *
 * - Groq (default): OpenAI-compatible API, generous free tier, no card.
 * - Anthropic: used if AI_PROVIDER=anthropic and ANTHROPIC_API_KEY is set.
 *
 * Kept as plain functions (no class state) so it's trivially unit-testable
 * and swapping providers is a one-line env var change, not a code change.
 */
import { ApiError } from '../utils/apiError.js';

const SYSTEM_INSTRUCTIONS = `You are a senior engineer answering questions about a codebase using only the code excerpts provided below. Each excerpt is labeled with its file path and line range. Answer the question grounded strictly in these excerpts, and explicitly mention which file(s) you drew the answer from (e.g. "in src/auth/login.js"). If the excerpts don't contain enough information to answer, say so plainly instead of guessing.`;

export function buildRagPrompt(question, chunks) {
  const context = chunks
    .map(
      (chunk, i) =>
        `[${i + 1}] ${chunk.filePath} (lines ${chunk.startLine}-${chunk.endLine}):\n\`\`\`\n${chunk.content}\n\`\`\``
    )
    .join('\n\n');

  return `${SYSTEM_INSTRUCTIONS}

Code excerpts:
${context}

Question: ${question}

Answer:`;
}

async function callGroq(prompt) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    throw new ApiError(502, `Groq API error: ${response.status}`);
  }
  const data = await response.json();
  return data.choices[0].message.content;
}

async function callAnthropic(prompt) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-5',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new ApiError(502, `Anthropic API error: ${response.status}`);
  }
  const data = await response.json();
  const textBlock = (data.content || []).find((b) => b.type === 'text');
  if (!textBlock) {
    throw new ApiError(502, 'No text content returned from Anthropic API');
  }
  return textBlock.text;
}

export async function generateAnswer(question, chunks) {
  const provider = (process.env.AI_PROVIDER || 'groq').toLowerCase();

  const hasKey =
    (provider === 'groq' && process.env.GROQ_API_KEY) ||
    (provider === 'anthropic' && process.env.ANTHROPIC_API_KEY);
  if (!hasKey) {
    throw new ApiError(500, `AI answer generation is not configured - no API key set for provider '${provider}'`);
  }

  const prompt = buildRagPrompt(question, chunks);

  let answer;
  if (provider === 'groq') {
    answer = await callGroq(prompt);
  } else if (provider === 'anthropic') {
    answer = await callAnthropic(prompt);
  } else {
    throw new ApiError(500, `Unknown AI_PROVIDER: ${provider}`);
  }

  const sources = chunks.map((c) => ({
    filePath: c.filePath,
    startLine: c.startLine,
    endLine: c.endLine,
    score: c.score,
  }));

  return { answer, sources };
}
