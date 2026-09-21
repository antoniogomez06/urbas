// Service worker mínimo: hace la web instalable. No guarda nada en caché a propósito:
// la app muestra sesión y datos privados, así que siempre se sirve desde la red.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
