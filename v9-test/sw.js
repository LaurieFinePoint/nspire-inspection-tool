// NSPIRE Field Inspection Tool: offline support.
// Keeps a copy of the tool on the device so it opens with no internet.
// When there is internet, it checks GitHub for a newer version first (for up to 3 seconds).
const CACHE = 'nspire-tool-9.2.2';
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function(cache) { return cache.addAll(FILES); })
      .then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys()
      .then(function(keys) {
        return Promise.all(keys.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
      })
      .then(function() { return self.clients.claim(); })
  );
});

function isPage(req, url) {
  return req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
}

function pageFromNetworkOrCache(req) {
  return new Promise(function(resolve) {
    var settled = false;
    function finish(res) { if (!settled && res) { settled = true; resolve(res); } }
    var timer = setTimeout(function() {
      caches.match('./index.html').then(finish);
    }, 3000);
    fetch(req, { cache: 'no-cache' }).then(function(res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function(c) { c.put('./index.html', copy); });
        clearTimeout(timer);
        finish(res);
      } else {
        caches.match('./index.html').then(function(hit) { clearTimeout(timer); finish(hit || res); });
      }
    }).catch(function() {
      caches.match('./index.html').then(function(hit) {
        clearTimeout(timer);
        finish(hit || new Response('The inspection tool has not been saved on this device yet. Open it once with Wi-Fi.', { headers: { 'Content-Type': 'text/plain' } }));
      });
    });
  });
}

self.addEventListener('fetch', function(event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // The sender address file always comes from GitHub, never from the stored copy
  if (url.pathname.endsWith('/sender-config.json')) return;
  if (isPage(req, url)) {
    event.respondWith(pageFromNetworkOrCache(req));
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function(hit) { return hit || fetch(req); })
  );
});
