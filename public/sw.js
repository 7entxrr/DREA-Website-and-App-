// Aura service worker: only makes the dashboard installable as an app.
// Nothing is cached, every request goes to the network (live trading data must never be stale).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
