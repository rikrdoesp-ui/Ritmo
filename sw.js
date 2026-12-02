/* Ritmo: trabajador sin conexión. Guarda la app en el dispositivo para que abra sin internet.
   Los datos de la usuaria NO pasan por aquí: viven cifrados en IndexedDB. */
const VERSION = '2026.12.01-19'; // cambiarla en cada publicación: es lo único que dispara la actualización
const CACHE = 'ritmo-' + VERSION;
const FILES = ['./', './index.html', './estilos.css', './app.js', './ciclo.js', './almacen.js', './collar.js', './textos.js', './manifest.webmanifest', './icon.svg',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ritmo-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* Primero lo guardado, sin re-escribir la caché: las versiones nuevas llegan solo al cambiar VERSION. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(caches.match(key, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});
