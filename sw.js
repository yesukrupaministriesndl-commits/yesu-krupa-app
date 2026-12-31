const C = "app-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  const keep = u.origin === location.origin || /jsdelivr\.net|fonts\.(googleapis|gstatic)\.com|bible\.helloao\.org/.test(u.host);
  if (e.request.method !== "GET" || !keep) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === "opaque") { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
self.addEventListener("push", e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || "Yesu Krupa", { body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png" }));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(clients.openWindow("/")); });
