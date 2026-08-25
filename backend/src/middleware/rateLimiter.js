import rateLimit from 'express-rate-limit';

// Protects the free-tier GitHub and Groq quotas from being burned by
// accidental double-submits or abuse - indexing and chat are the two
// endpoints that make outbound calls to those APIs.
export const indexingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many repo indexing requests - try again later' },
});

export const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many questions in a short time - slow down a bit' },
});
