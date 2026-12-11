// service worker for phone and browser alerts. it only shows the pushes sent by
// server/services/push.js; nothing is cached for offline use

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || 'ExpiryGuard', {
      body: data.body,
      icon: '/icon-192.png',
      data: { url: data.url || '/' },
    })
  );
});

// tapping the alert brings an open ExpiryGuard tab forward, or opens one
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(openPage(url));
});

async function openPage(url) {
  const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const tab = tabs.find((t) => t.url === url);
  if (tab) return tab.focus();
  return self.clients.openWindow(url);
}
