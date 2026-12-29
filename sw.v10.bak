/* Pediatric Drug Guide Egypt - offline cache */
var CACHE = 'dg-v10';
var CORE = ['./index.html','./data.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) {
      return c.add(new Request(u, {cache: 'reload'})).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'warm' && Array.isArray(e.data.urls)) {
    var done = 0;
    var port = e.ports && e.ports[0];
    e.waitUntil(caches.open(CACHE).then(function (c) {
      return e.data.urls.reduce(function (p, u) {
        return p.then(function () {
          return c.match(u).then(function (hit) {
            if (hit) { done++; return; }
            return fetch(u).then(function (r) { if (r && r.ok) return c.put(u, r.clone()); }).catch(function () {});
          }).then(function () {
            done++;
            if (port) port.postMessage({done: done, total: e.data.urls.length});
          });
        });
      }, Promise.resolve());
    }));
  }
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (e.request.url.indexOf('ts=') > -1) {
    e.respondWith(fetch(e.request).then(function (r) {
      if (r && r.ok) { var c = r.clone(); caches.open(CACHE).then(function (k) { k.put('./data.js', c); }).catch(function(){}); }
      return r;
    }).catch(function () { return caches.match('./data.js'); }));
    return;
  }
  e.respondWith(
    caches.match(e.request, {ignoreSearch: true}).then(function (hit) {
      if (hit) return hit;
      return fetch(e.request).then(function (res) {
        var same = new URL(e.request.url).origin === location.origin;
        if (res && (res.ok || res.type === 'opaque') && (same || e.request.destination === 'image')) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        if (e.request.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});
