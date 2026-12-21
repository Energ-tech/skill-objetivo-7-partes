/* Service worker do checklist offline — Tubarão Express.
 * Registrado apenas por /app/checklists/novo (escopo restrito).
 * - Navegações para /app/checklists/novo: network-first, com fallback ao cache.
 * - /_next/static/* e /brand/*: cache-first.
 * - Nunca cacheia /api/*, requisições não-GET nem chamadas ao Supabase.
 */
const VERSION = "v1";
const PAGE_CACHE = `te-checklist-pages-${VERSION}`;
const ASSET_CACHE = `te-checklist-assets-${VERSION}`;
const PAGE_PATH = "/app/checklists/novo";
const KEEP = [PAGE_CACHE, ASSET_CACHE];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("te-checklist-") && !KEEP.includes(k)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function isAsset(url) {
  return url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/"));
}

function isChecklistPage(url) {
  return url.origin === self.location.origin && (url.pathname === PAGE_PATH || url.pathname === PAGE_PATH + "/");
}

async function cachePage(response) {
  // Não guarda redirecionamentos (ex.: sessão expirada → /login) nem erros.
  if (!response || !response.ok || response.redirected || response.type !== "basic") return;
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(PAGE_PATH, response);
}

async function networkFirstPage(request) {
  try {
    const response = await fetch(request);
    cachePage(response.clone());
    return response;
  } catch {
    const cached = await caches.match(PAGE_PATH, { cacheName: PAGE_CACHE });
    if (cached) return cached;
    return new Response(
      "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Sem conexão</title>" +
        "<body style='font-family:system-ui;padding:2rem;text-align:center'><h1>Sem conexão</h1>" +
        "<p>Abra o checklist uma vez com internet para habilitar o uso offline neste aparelho.</p></body>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}

async function cacheFirstAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase e outros domínios: rede direta
  if (url.pathname.startsWith("/api/")) return;
  // RSC/prefetch de navegação no cliente: não interceptar
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate" && isChecklistPage(url)) {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (isAsset(url)) {
    event.respondWith(cacheFirstAsset(request));
  }
});

// A página informa os arquivos já carregados para que fiquem disponíveis offline.
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "PRECACHE") return;
  event.waitUntil(
    (async () => {
      const assets = await caches.open(ASSET_CACHE);
      const urls = (Array.isArray(data.urls) ? data.urls : []).filter((u) => {
        try {
          return isAsset(new URL(u));
        } catch {
          return false;
        }
      });
      await Promise.all(
        urls.map(async (u) => {
          if (await assets.match(u)) return;
          try {
            const r = await fetch(u, { credentials: "same-origin" });
            if (r.ok) await assets.put(u, r);
          } catch {
            /* ignora */
          }
        }),
      );
      if (data.page && isChecklistPage(new URL(data.page, self.location.origin))) {
        try {
          const r = await fetch(PAGE_PATH, { credentials: "same-origin" });
          await cachePage(r);
        } catch {
          /* ignora */
        }
      }
    })(),
  );
});
