'use strict';

const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

function limiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({ message, code: 'RATE_LIMITED' });
    },
  });
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const apiLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 1200,
  message: 'Too many requests. Please slow down and try again in a few minutes.',
});

const registerLimiter = limiter({
  windowMs: HOUR,
  limit: 20,
  message: 'Too many sign-up attempts. Please try again later.',
});

const loginLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 20,
  skipSuccessfulRequests: true,
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
});

const forgotPasswordLimiter = limiter({
  windowMs: HOUR,
  limit: 8,
  message: 'Too many password reset requests. Please try again later.',
});

const resetPasswordLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 20,
  message: 'Too many attempts. Please wait a few minutes and try again.',
});

const shareVerifyLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 30,
  skipSuccessfulRequests: true,
  message: 'Too many password attempts for this link. Please wait 15 minutes and try again.',
});

// Change-password checks the current password with bcrypt. Limit wrong guesses per user.
const changePasswordLimiter = limiter({
  windowMs: FIFTEEN_MINUTES,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many password attempts. Please wait a few minutes and try again.',
});

// Limit outbound share emails per signed-in user, so the app cannot be used to send bulk mail.
const shareEmailLimiter = rateLimit({
  windowMs: HOUR,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?._id ? `user:${req.user._id}` : ipKeyGenerator(req.ip)),
  // Creating a plain link (no recipient email) does not send mail, so do not count it.
  skip: (req) => !(req.body && (req.body.email || req.body.recipientEmail)),
  handler: (_req, res, _next, options) => {
    res.status(options.statusCode).json({
      message: 'Too many share emails were sent. Please wait an hour and try again.',
      code: 'RATE_LIMITED',
    });
  },
});

module.exports = {
  apiLimiter,
  registerLimiter,
  loginLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  shareVerifyLimiter,
  changePasswordLimiter,
  shareEmailLimiter,
};
