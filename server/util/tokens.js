const crypto = require('crypto');

// for password reset and invite links. the link gets the token, the database
// only keeps the hash, so a leaked database can't be used to reset passwords
function newToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

module.exports = { newToken, hashToken };
