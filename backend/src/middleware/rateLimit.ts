/**
 * middleware/rateLimit.ts - RATE LIMITING (protection against abuse).
 *
 * Each limiter counts requests per IP address within a time window; once the limit is reached
 * the client receives HTTP 429 "Too Many Requests" with a friendly message until the window
 * ends.
 * Three limiters with different strictness:
 * - aiLimiter            : AI routes (each request costs Gemini quota)
 * - passwordResetLimiter : forgot-password (prevents guessing mobile numbers)
 * - apiLimiter           : the whole API (general backstop)
 */

import rateLimit from "express-rate-limit";

/**
 * Strict limiter for AI endpoints — these call the paid LLM, so we cap usage
 * per IP to prevent abuse and runaway cost.
 */
export const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 30, // 30 AI requests per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "You've sent a lot of AI requests. Please wait a few minutes and try again.",
  },
});

/**
 * Strict limiter for password reset — the email + mobile check could otherwise
 * be brute-forced by guessing phone numbers.
 */
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 reset attempts per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset attempts. Please try again after 15 minutes." },
});

/**
 * Generous global limiter as a general abuse backstop. High enough not to
 * interfere with normal use (incl. the app's 25s notification/badge polling).
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please slow down and try again shortly." },
});

/**
 * Video call signaling: setting up one call sends a burst of small messages (offer, answer and
 * many network candidates), so it gets its own, more generous limit instead of the general one.
 */
export const signalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many call messages. Please wait a moment." },
});
