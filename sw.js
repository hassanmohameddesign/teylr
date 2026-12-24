/* Teylr service worker: keeps the app shell on the device so it opens offline. */
var CACHE = 'teylr-v119';
var ASSETS = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './indicators.js',
    './analysts.js',
    './analysts2.js',
    './analysts3.js',
    './manifest.webmanifest',
    './brief.json',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            return cache.addAll(ASSETS);
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (key) {
                return key === CACHE ? null : caches.delete(key);
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function (event) {
    var request = event.request;
    if (request.method !== 'GET') return;

    var url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    /* navigations go to the network first, so a reload always gets the newest
       index.html and with it the newest asset versions; the cache is the offline fallback */
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request, { cache: 'no-store' }).then(function (response) {
                var copy = response.clone();
                caches.open(CACHE).then(function (cache) { cache.put('./index.html', copy); });
                return response;
            }).catch(function () {
                return caches.match('./index.html').then(function (cached) {
                    return cached || caches.match('./');
                });
            })
        );
        return;
    }

    /* data files change without the app shell changing, so they go to the network
       first; the cache is only a fallback for when the device is offline */
    var isData = /\/(newsfeed|collector-status)\.json$/.test(url.pathname);
    if (isData) {
        event.respondWith(
            fetch(request, { cache: 'no-store' }).then(function (response) {
                if (response.ok) {
                    var copy = response.clone();
                    caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
                }
                return response;
            }).catch(function () {
                return caches.match(request).then(function (cached) {
                    return cached || Response.error();
                });
            })
        );
        return;
    }

    event.respondWith(
        caches.match(request).then(function (cached) {
            if (cached) return cached;
            return fetch(request).then(function (response) {
                /* never keep a failure: a cached 404 would be served forever */
                if (response.ok) {
                    var copy = response.clone();
                    caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
                }
                return response;
            });
        })
    );
});

self.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
