// Service worker : permet d'ouvrir l'app même sans réseau.
// Il ne touche JAMAIS aux données (elles sont dans le localStorage de l'app).
// Pour forcer une mise à jour des fichiers après modification, change le numéro ci-dessous.
var CACHE = 'muscu-v7';
var FILES = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'fonts/changa-one.woff2',
  'fonts/onest.woff2',
  'img/b-analyse.webp',
  'img/b-balance.webp',
  'img/b-barre.webp',
  'img/b-conseil.webp',
  'img/b-fier.webp',
  'img/b-flex.webp',
  'img/b-hanches.webp',
  'img/b-motive.webp',
  'img/b-neutre.webp',
  'img/b-pensif.webp',
  'img/c-analyse.webp',
  'img/c-balance.webp',
  'img/c-barre.webp',
  'img/c-conseil.webp',
  'img/c-fier.webp',
  'img/c-flex.webp',
  'img/c-hanches.webp',
  'img/c-motive.webp',
  'img/c-neutre.webp',
  'img/c-pensif.webp',
  'img/c-pouce.webp',
  'img/c-record.webp',
  'img/f-analyse.webp',
  'img/f-balance.webp',
  'img/f-barre.webp',
  'img/f-conseil.webp',
  'img/f-fier.webp',
  'img/f-flex.webp',
  'img/f-hanches.webp',
  'img/f-motive.webp',
  'img/f-neutre.webp',
  'img/f-pensif.webp',
  'img/f-pouce.webp',
  'img/f-record.webp',
  'img/i-barre.webp',
  'img/i-calendrier.webp',
  'img/i-chrono.webp',
  'img/i-coffre.webp',
  'img/i-courbe.webp',
  'img/i-flamme.webp',
  'img/i-haltere.webp',
  'img/i-m_abdos.webp',
  'img/i-m_biceps.webp',
  'img/i-m_dos.webp',
  'img/i-m_epaules.webp',
  'img/i-m_jambes.webp',
  'img/i-m_pectoraux.webp',
  'img/i-m_triceps.webp',
  'img/i-medaille.webp',
  'img/i-pesee.webp',
  'img/i-saisie.webp',
  'img/i-trophee.webp',
  'img/scene-s.webp',
  'img/scene.webp'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('muscu-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Images et polices : toujours depuis le cache (rien à retélécharger).
// Le reste : réponse immédiate depuis le cache, mise à jour en arrière-plan.
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  var still = /\.(webp|woff2|png)$/.test(url.pathname);
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (cached) {
        if (cached && still) return cached;
        var network = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(function () { return cached || (req.mode === 'navigate' ? cache.match('index.html') : Response.error()); });
        return cached || network;
      });
    })
  );
});
