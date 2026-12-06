// Service worker de la app instalada. A propósito hace muy poco: no guarda copias de las
// páginas ni de la API (los precios, el stock y los pedidos tienen que verse siempre al día).
// Solo guarda la página «Sin conexión» y la muestra si se abre la app sin internet.
const CACHE = "anita-offline-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icono-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // todo lo demás va directo a la red
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
