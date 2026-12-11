// browser and phone notifications (Web Push). generate the keys once with
// npx web-push generate-vapid-keys and put them in .env
const webpush = require('web-push');
const { PushSubscription } = require('../models');

function isEnabled() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

function publicKey() {
  return isEnabled() ? process.env.VAPID_PUBLIC_KEY : null;
}

// the push services used by Chrome, Firefox, Edge and Safari. the server sends a
// request to whatever endpoint is saved, so anything else is refused
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com'];

function isPushServiceUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  return PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}

// message is { title, body, url } and is read by client/public/sw.js
async function sendToUser(userId, message) {
  if (!isEnabled()) return 0;

  const subscriptions = await PushSubscription.findAll({ where: { userId } });
  const options = {
    TTL: 24 * 60 * 60, // drop it if the phone stays offline for a day
    timeout: 10000, // so one slow push service can't hold up the morning run
    vapidDetails: {
      subject: process.env.VAPID_SUBJECT,
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    },
  };

  let sent = 0;
  for (const sub of subscriptions) {
    const target = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    try {
      await webpush.sendNotification(target, JSON.stringify(message), options);
      sent += 1;
    } catch (err) {
      // 404 and 410 mean the browser turned alerts off or the subscription expired
      if (err.statusCode === 404 || err.statusCode === 410) await sub.destroy();
      else console.error(`[push] user ${userId}: ${err.message}`);
    }
  }
  return sent;
}

module.exports = { isEnabled, publicKey, isPushServiceUrl, sendToUser };
