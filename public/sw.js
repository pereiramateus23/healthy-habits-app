// Service Worker para cache de recursos estáticos e suporte offline, com estratégias de cache-first para arquivos e bypass para requisições de API
const CACHE = "healthy-habits-v1";
const ASSETS = ["/", "/index.html", "/styles.css", "/app.js", "/manifest.json", "/icon.svg"];
// Durante a instalação, o service worker abre o cache e adiciona os recursos estáticos definidos na lista ASSETS
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))) // Limpa caches antigos que não correspondem ao nome atual do cache, garantindo que apenas a versão mais recente seja mantida
    )
  );
});
// Durante a fase de fetch, o service worker intercepta as requisições, ignorando aquelas que contêm "/api/" para permitir a comunicação com o backend, e para as demais, tenta servir do cache primeiro, e se não encontrar, busca na rede, armazena no cache e retorna a resposta
self.addEventListener("fetch", (event) => {
  if (event.request.url.includes("/api/")) return;

  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached || fetch(event.request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
    )
  );
});
