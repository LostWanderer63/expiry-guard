import { api } from './api.js';

// phone and browser alerts. the service worker that shows them is public/sw.js

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// the server key is base64url text, the browser wants the raw bytes
function keyToBytes(key) {
  const padded = key + '='.repeat((4 - (key.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

// one of: not-set-up (no keys on the server), unsupported, blocked, off, on
export async function loadPushState() {
  const { publicKey } = await api('/push/key');
  if (!publicKey) return 'not-set-up';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';

  const subscription = await currentSubscription();
  if (!subscription) return 'off';
  // send it again in case the server dropped it, e.g. after a password reset
  await api('/push/subscribe', { method: 'POST', body: subscription.toJSON() });
  return 'on';
}

// returns the new state. the permission prompt has to come first, while the
// click still counts as the user asking (Safari is strict about this)
export async function turnOnPush() {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';

  const { publicKey } = await api('/push/key');
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;

  // a subscription made with an older server key can't be reused
  const old = await registration.pushManager.getSubscription();
  if (old) await old.unsubscribe();

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyToBytes(publicKey),
  });
  await api('/push/subscribe', { method: 'POST', body: subscription.toJSON() });
  return 'on';
}

// the browser side goes first. if telling the server fails, the next push
// gets a "gone" answer and the server deletes it then
export async function turnOffPush() {
  if (!pushSupported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await api('/push/unsubscribe', { method: 'POST', body: { endpoint: subscription.endpoint } });
}
