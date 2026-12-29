/* Pediatric Drug Guide Egypt - offline shell, iOS Safari PWA safe */
var CACHE = 'dg-v11';
var SCOPE = self.registration.scope;              /* absolute, ends with / */
var SHELL = ['index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
var DATA = 'data.js';

function abs(p) { return new URL(p, SCOPE).href; }

/* a slow or hung request must never block the install forever */
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise(function (res) { setTimeout(res, ms); })
  ]);
}

/* ---------- install: small shell only, fast and reliable ---------- */
self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    var c = await caches.open(CACHE);
    for (var i = 0; i < SHELL.length; i++) {
      try { await withTimeout(c.add(abs(SHELL[i])), 8000); } catch (err) {}
    }
    await self.skipWaiting();
  })());
});

/* ---------- activate: take over open pages, drop older caches, pull data.js ---------- */
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var ks = await caches.keys();
    await Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
    /* background: the data file is large, so it never blocks activation */
    try {
      var c = await caches.open(CACHE);
      var hit = await c.match(abs(DATA), { ignoreSearch: true });
      if (!hit) {
        fetch(abs(DATA)).then(function (r) { if (r && r.ok) c.put(abs(DATA), r.clone()); }).catch(function () {});
      }
    } catch (err) {}
  })());
});

/* ---------- messages: status / seed / skipWaiting ---------- */
self.addEventListener('message', function (e) {
  var d = e.data || {};
  var port = e.ports && e.ports[0];
  if (d.type === 'status') {
    e.waitUntil(status().then(function (s) { if (port) port.postMessage(s); }));
    return;
  }
  if (d.type === 'skipWaiting') { self.skipWaiting(); return; }
  if (d.type === 'seed') {
    e.waitUntil((async function () {
      var c = await caches.open(CACHE);
      var list = (d.urls || []).slice();
      var done = 0;
      for (var i = 0; i < list.length; i++) {
        var u = abs(list[i]);
        try {
          var hit = await c.match(u, { ignoreSearch: true });
          if (!hit) {
            var r = await fetch(u, { cache: 'no-cache' });
            if (r && r.ok) await c.put(u, r.clone());
          }
        } catch (err) {}
        done++;
        if (port) port.postMessage({ done: done, total: list.length, url: list[i] });
      }
    })());
  }
});

async function status() {
  var c = await caches.open(CACHE);
  var keys = await c.keys();
  var out = { cache: CACHE, entries: keys.length, shell: false, data: false, sprites: 0 };
  for (var i = 0; i < keys.length; i++) {
    var u = keys[i].url;
    if (/\/index\.html(\?|$)/.test(u) || u === SCOPE) out.shell = true;
    if (/\/data\.js(\?|$)/.test(u)) out.data = true;
    if (u.indexOf('/sprites/') > -1) out.sprites++;
  }
  return out;
}

/* ---------- fetch ---------- */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var sameOrigin = url.origin === self.location.origin;

  /* any navigation in scope: fresh HTML when the network answers quickly,
     the cached shell otherwise, whatever the query string or hash */
  if (req.mode === 'navigate') {
    e.respondWith((async function () {
      var c = await caches.open(CACHE);
      var cached = await c.match(abs('index.html'), { ignoreSearch: true });
      if (navigator.onLine !== false) {
        try {
          var fresh = await withTimeout(fetch(req), 3500);
          if (fresh && fresh.ok && fresh.type !== 'opaque') {
            c.put(abs('index.html'), fresh.clone()).catch(function () {});
            return fresh;
          }
        } catch (err) {}
      }
      if (cached) return cached;
      try { return await fetch(req); } catch (err) {
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:24px;direction:rtl;text-align:center;line-height:1.9">التطبيق لسه بيتجهز للعمل بدون إنترنت.<br>افتحه مرة واحدة وأنت متصل، سيب شاشة التجهيز تخلص، وبعدها هيشتغل بدون نت.</body>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  /* version probe: network first, cached data.js as fallback */
  if (url.search.indexOf('ts=') > -1) {
    e.respondWith(fetch(req).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(abs(DATA), copy); }).catch(function () {}); }
      return r;
    }).catch(function () { return caches.match(abs(DATA)); }));
    return;
  }

  /* everything else: cache first, then network, keeping what we fetch */
  e.respondWith((async function () {
    var c = await caches.open(CACHE);
    var hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      var res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque') && (sameOrigin || req.destination === 'image')) {
        c.put(req, res.clone()).catch(function () {});
      }
      return res;
    } catch (err) {
      var again = await c.match(req, { ignoreSearch: true });
      if (again) return again;
      if (req.destination === 'image') return new Response('', { status: 204 });
      return new Response('', { status: 504 });
    }
  })());
});
