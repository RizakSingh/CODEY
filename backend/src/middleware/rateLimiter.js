import rateLimit from 'express-rate-limit';

// Protects the free-tier GitHub and Groq quotas from being burned by
// accidental double-submits or abuse - indexing and chat are the two
// endpoints that make outbound calls to those APIs.
//
// Counted per signed-in user (both routes run requireAuth first). Behind
// Render's proxy every visitor can share one IP, so counting by IP would let
// one person use up everyone's limit.
const keyGenerator = (req) => req.user.id;

export const indexingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many repo indexing requests - try again later' },
});

export const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many questions in a short time - slow down a bit' },
});
