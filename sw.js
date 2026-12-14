// Guarda o app no celular para abrir rápido e funcionar sem internet.
// As questões são buscadas na internet primeiro (sempre a versão mais nova) e a cópia salva é usada só se estiver offline.
const CACHE = "banco-aocp-v7";
const ARQS = ["./", "index.html", "estilo.css", "app.js", "arte.js", "vendor/supabase.js", "manifest.webmanifest", "icones/icone-192.png", "icones/icone-512.png", "icones/icone-maskable-512.png", "icones/apple-180.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); const u = new URL(e.request.url); u.search = "";
    caches.open(CACHE).then(c => c.put(u.href, copia)); return r;
  }).catch(() => { const u = new URL(e.request.url); u.search = ""; return caches.match(u.href); }));
});
