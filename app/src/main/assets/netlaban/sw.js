// sw.js — cache app shell for offline launch
const CACHE = 'netlaban-premium-player-v2';
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './api.js',
  './store.js',
  './manifest.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  
  // Never cache API calls (always live)
  if (url.hostname.includes('archive.org') && url.pathname.includes('/advancedsearch')) {
    return; // let it go to network
  }
  
  // Cache-first for shell, network-first for media
  if (e.request.destination === 'video') return;
  
  e.respondWith(
    caches.match(e.request).then(hit => {
      if (hit) return hit;
      return fetch(e.request).then(res => {
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
