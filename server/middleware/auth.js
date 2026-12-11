const jwt = require('jsonwebtoken');
const { User } = require('../models');
const HttpError = require('../util/httpError');

function signToken(user) {
  return jwt.sign({ sub: user.id, v: user.tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

async function requireAuth(req, res, next) {
  const header = req.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Sign in to continue.');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Your session has expired. Sign in again.');
  }

  // tokenVersion goes up on sign out and password reset, which ends old sessions
  const user = await User.findByPk(payload.sub);
  if (!user || user.tokenVersion !== (payload.v || 0)) {
    throw new HttpError(401, 'Your session has expired. Sign in again.');
  }
  req.user = user;
  next();
}

module.exports = { signToken, requireAuth };
