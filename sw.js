const CACHE_NAME = "bizyako-shell-v14";
const APP_SHELL = [
  "./",
  "./index.html",
  "./src/styles.css?v=customer-claims-uploads-1",
  "./src/app.mjs?v=customer-claims-uploads-1",
  "./src/api.mjs",
  "./src/insuranceCore.mjs",
  "./manifest.webmanifest",
  "./app-icon.svg",
  "./app-icon-192.png",
  "./app-icon-512.png",
  "./assets/login-scene-coast.svg",
  "./assets/login-scene-road.svg",
  "./assets/login-scene-office.svg",
  "./assets/login-office-reference.png",
  "./assets/login-hero-advisor.jpg",
  "./assets/login-hero-welcome.jpg",
  "./assets/login-hero-consultation.jpg",
  "./assets/login-hero-team.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("bizyako-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/") || url.pathname.endsWith(".pdf")) return;
  const shell = APP_SHELL.map((path) => new URL(path, self.location.href).pathname);
  if (!shell.includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
    const target = new URL(event.notification.data?.url || "./", self.location.href).href;
    if (existing) return existing.navigate(target).then(() => existing.focus());
    return self.clients.openWindow(target);
  }));
});
