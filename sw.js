/* Haute Courtière : fonctionnement sans internet et alertes.
   Les fichiers de l'appli sont gardés sur le téléphone ; les règles chiffrées (donnees.enc) sont toujours reprises du serveur
   quand il y a du réseau, sinon la dernière copie gardée sert.
   Changer VERSION à chaque mise en ligne du programme : le téléphone prend alors la nouvelle version à l'ouverture suivante. */
const VERSION = 'hc-2026-12-24-3';
const POLICES = 'hc-polices';
const DONNEES = 'hc-donnees';
const FICHIERS = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest',
  'icones/apple-touch-icon.png', 'icones/icone-192.png', 'icones/icone-512.png'];

/* cache: 'reload' : toujours les fichiers neufs du serveur (GitHub Pages garde une copie 10 minutes ; leçon de Petite Fortune, 22/12/2026) */
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k !== VERSION && k !== POLICES && k !== DONNEES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(POLICES).then(async c => {
      const vu = await c.match(req);
      if (vu) return vu;
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/donnees.enc')) {
    /* Réseau d'abord : les règles à jour dès qu'elles sont en ligne */
    e.respondWith(caches.open(DONNEES).then(async c => {
      try {
        const r = await fetch(new Request(url.origin + url.pathname, { cache: 'no-store' }));
        if (r.ok) { c.put('donnees.enc', r.clone()); return r; }
        throw new Error('serveur');
      } catch (err) {
        const vu = await c.match('donnees.enc');
        if (vu) return vu;
        throw err;
      }
    }));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});

/* Alerte reçue : une notification, et la pastille sur l'icône */
self.addEventListener('push', e => {
  let d = { titre: 'Haute Courtière', corps: 'Nouveau flash : touche pour le lire.' };
  try { if (e.data) d = Object.assign(d, e.data.json()); } catch (err) { try { d.corps = e.data.text(); } catch (e2) {} }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.titre, { body: d.corps, icon: 'icones/icone-192.png', tag: d.tag || 'flash', data: { url: './#flash' } }),
    (self.navigator && self.navigator.setAppBadge) ? self.navigator.setAppBadge(d.nombre || 1).catch(() => {}) : Promise.resolve()
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const cible = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(liste => {
    for (const c of liste) { if ('focus' in c) { c.navigate(cible).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(cible);
  }));
});
