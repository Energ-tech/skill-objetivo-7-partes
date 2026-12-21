"use client";

import { useEffect } from "react";

const SCOPE = "/app/checklists/novo";

/**
 * Registra o service worker apenas nesta página (escopo /app/checklists/novo)
 * e pede que ele guarde no cache os arquivos já carregados, para abrir offline.
 */
export function useServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js", { scope: SCOPE })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        if (cancelled || !reg.active) return;
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => {
            try {
              const url = new URL(u);
              return url.origin === location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/brand/"));
            } catch {
              return false;
            }
          });
        reg.active.postMessage({ type: "PRECACHE", urls, page: location.pathname });
      })
      .catch(() => {
        /* sem suporte: o app continua funcionando online */
      });
    return () => {
      cancelled = true;
    };
  }, []);
}
