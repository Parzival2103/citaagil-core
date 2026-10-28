self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Sin respondWith: la red sigue sirviendo cada petición. Sirve para poder instalar la app,
// no para guardar páginas ni sesiones.
self.addEventListener('fetch', () => {})
