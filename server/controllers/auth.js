const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize, User, Store, StoreMember, PushSubscription } = require('../models');
const { signToken } = require('../middleware/auth');
const { newToken, hashToken } = require('../util/tokens');
const mail = require('../services/mail');
const HttpError = require('../util/httpError');

const RESET_MINUTES = 30;

function cleanEmail(value) {
  return String(value || '').trim().toLowerCase();
}

async function register(req, res) {
  const name = (req.body.name || '').trim();
  const email = cleanEmail(req.body.email);
  const password = req.body.password || '';
  const storeName = (req.body.storeName || '').trim();

  if (!name) throw new HttpError(400, 'Enter your name.');
  if (!email) throw new HttpError(400, 'Enter your email address.');
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');
  if (await User.findOne({ where: { email } })) {
    throw new HttpError(409, 'An account with this email already exists. Sign in instead.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await sequelize.transaction(async (transaction) => {
    const created = await User.create({ name, email, passwordHash }, { transaction });
    // staff joining through an invite don't send a store name
    if (storeName) {
      const store = await Store.create(
        { name: storeName, type: req.body.storeType || 'grocery', userId: created.id },
        { transaction }
      );
      await StoreMember.create({ storeId: store.id, userId: created.id, role: 'owner' }, { transaction });
    }
    return created;
  });

  res.status(201).json({ token: signToken(user), user: user.toPublic() });
}

async function login(req, res) {
  const email = cleanEmail(req.body.email);
  const password = req.body.password || '';

  const user = email ? await User.findOne({ where: { email } }) : null;
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new HttpError(401, 'That email and password don’t match.');

  res.json({ token: signToken(user), user: user.toPublic() });
}

async function me(req, res) {
  res.json({ user: req.user.toPublic() });
}

// always gives the same answer so nobody can use it to check which emails have accounts
async function forgotPassword(req, res) {
  const email = cleanEmail(req.body.email);
  const user = email ? await User.findOne({ where: { email } }) : null;

  if (user) {
    const { token, hash } = newToken();
    await user.update({
      resetTokenHash: hash,
      resetTokenExpires: new Date(Date.now() + RESET_MINUTES * 60 * 1000),
    });
    const link = mail.appLink(`/reset-password?token=${token}`);
    // not awaited, so the response takes the same time whether or not the account exists
    mail
      .sendMail({
        to: user.email,
        subject: 'Reset your ExpiryGuard password',
        text: `Hi ${user.name},\n\nOpen this link to choose a new password. It works for ${RESET_MINUTES} minutes.\n\n${link}\n\nIf you didn't ask for this, ignore this email and your password stays the same.`,
      })
      .catch((err) => console.error('[mail] reset email failed:', err.message));
  }

  res.json({ message: 'If that email has an account, a reset link is on its way.' });
}

async function resetPassword(req, res) {
  const token = String(req.body.token || '');
  const password = req.body.password || '';
  if (password.length < 8) throw new HttpError(400, 'Use a password with at least 8 characters.');

  const user = token
    ? await User.findOne({ where: { resetTokenHash: hashToken(token), resetTokenExpires: { [Op.gt]: new Date() } } })
    : null;
  if (!user) throw new HttpError(400, 'This reset link has expired or was already used. Ask for a new one.');

  await user.update({
    passwordHash: await bcrypt.hash(password, 10),
    resetTokenHash: null,
    resetTokenExpires: null,
    tokenVersion: user.tokenVersion + 1,
  });
  // someone else may have had the account, so stop pushing alerts to their browsers too
  await PushSubscription.destroy({ where: { userId: user.id } });
  res.json({ message: 'Password changed. Sign in with your new password.' });
}

// every token carries the tokenVersion it was made with, so raising it makes all
// of this account's tokens fail in requireAuth: signed out on every device
async function logout(req, res) {
  await req.user.increment('tokenVersion');
  await PushSubscription.destroy({ where: { userId: req.user.id } });
  res.status(204).end();
}

module.exports = { register, login, me, logout, forgotPassword, resetPassword };
