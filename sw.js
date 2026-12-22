// Opens instantly and offline from the cache, then refreshes every file in the background.
// Files are swapped only when all of them have arrived, so two versions are never mixed.
// A new file in the project must be added to this list.
const CACHE = 'bubutronics';
const FILES = [
  './', 'config.js', 'manifest.webmanifest', 'css/app.css', 'vendor/preact-htm.js', 'vendor/supabase.js',
  'js/main.js', 'js/ui.js', 'js/store.js', 'js/sync.js', 'js/router.js', 'js/dates.js', 'js/finance.js', 'js/groceries.js', 'js/emoji.js', 'js/holidays.js', 'js/event-text.js', 'js/plans.js',
  'js/views/plans.js', 'js/views/calendar.js', 'js/views/money.js', 'js/views/bills.js', 'js/views/shop.js', 'js/views/settings.js',
  'widget/bubutronics.js', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png',
];

async function refresh() {
  const fresh = await Promise.all(FILES.map(async (file) => {
    const response = await fetch(file, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not refresh ${file}`);
    return [file, response];
  }));
  const cache = await caches.open(CACHE);
  let changed = false;
  for (const [file, response] of fresh) {
    const old = await cache.match(file);
    if (old && (await old.text()) !== (await response.clone().text())) changed = true;
    await cache.put(file, response);
  }
  return changed;
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(refresh()); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(caches.match('./', { ignoreSearch: true }).then((hit) => hit ?? fetch(e.request)));
    e.waitUntil(refresh().then(async (changed) => {
      if (changed) for (const client of await self.clients.matchAll()) client.postMessage('updated');
    }).catch(() => { /* Offline: keep the cached version. */ }));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(e.request)));
});

self.addEventListener('push', (e) => {
  const { title = 'Bubutronics', body = '' } = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(title, { body, icon: 'icons/icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(([open]) => (open ? open.focus() : self.clients.openWindow('./#/calendario'))));
});
