const { rateLimit } = require('express-rate-limit');

const MINUTE = 60 * 1000;

function limiter(windowMs, limit, message, options = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message },
    ...options,
  });
}

// only failed attempts count, so a shop full of staff signing in is fine
const loginLimiter = limiter(15 * MINUTE, 10, 'Too many failed attempts. Wait 15 minutes and try again.', {
  skipSuccessfulRequests: true,
});

// sign ups and reset emails
const emailLimiter = limiter(60 * MINUTE, 10, 'Too many requests. Try again in an hour.');

// "send today's alert now". whatsapp messages cost money
const alertLimiter = limiter(60 * MINUTE, 10, 'The alert was sent several times this hour already. Try again later.');

// every gemini call costs money
const aiLimiter = limiter(60 * MINUTE, 60, 'That’s a lot of AI requests for one hour. Try again later.');

module.exports = { loginLimiter, emailLimiter, alertLimiter, aiLimiter };
