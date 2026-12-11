const { PushSubscription } = require('../models');
const push = require('../services/push');
const { hashToken } = require('../util/tokens');
const HttpError = require('../util/httpError');

// null tells the app that push isn't set up on this server
async function key(req, res) {
  res.json({ publicKey: push.publicKey() });
}

// body is what the browser's subscription.toJSON() gives: { endpoint, keys: { p256dh, auth } }
async function subscribe(req, res) {
  const endpoint = String(req.body.endpoint || '');
  const p256dh = String(req.body.keys?.p256dh || '');
  const auth = String(req.body.keys?.auth || '');

  const valid = push.isPushServiceUrl(endpoint) && endpoint.length <= 2000
    && p256dh && p256dh.length <= 255
    && auth && auth.length <= 255;
  if (!valid) throw new HttpError(400, 'This browser sent alert details the server can’t use.');

  // a shared shop computer may have been signed in as someone else before,
  // so an endpoint that's already saved moves to whoever is signed in now
  const endpointHash = hashToken(endpoint);
  const existing = await PushSubscription.findOne({ where: { endpointHash } });
  if (existing) await existing.update({ userId: req.user.id, p256dh, auth });
  else await PushSubscription.create({ endpoint, endpointHash, p256dh, auth, userId: req.user.id });

  res.status(201).json({ message: 'Alerts are on for this device.' });
}

async function unsubscribe(req, res) {
  const endpointHash = hashToken(String(req.body.endpoint || ''));
  await PushSubscription.destroy({ where: { endpointHash, userId: req.user.id } });
  res.status(204).end();
}

module.exports = { key, subscribe, unsubscribe };
