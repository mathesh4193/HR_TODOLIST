const rateLimit = require('express-rate-limit');

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1200, // generous for single-person dashboard & polling/search
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down briefly.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many unlock attempts. Please try again in 15 minutes.' },
});

module.exports = { apiLimiter, authLimiter };
