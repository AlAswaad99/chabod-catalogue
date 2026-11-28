"use client";

import { useEffect } from "react";
import { OFFLINE_DATA_CACHE, OFFLINE_DATA_URL, OFFLINE_SYNCED_AT_KEY } from "@/lib/offline";

const SYNC_EVERY_MS = 6 * 60 * 60 * 1000; // 6 hours

// Registers the service worker (production only) and keeps an up-to-date copy
// of the whole catalogue on the device, so any song can be read offline.
// Rendered once in the signed-in layout; it draws nothing.
export function OfflineSync() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }

    async function sync() {
      if (!navigator.onLine || typeof caches === "undefined") return;
      let last = 0;
      try {
        last = Number(localStorage.getItem(OFFLINE_SYNCED_AT_KEY) ?? 0);
      } catch {}
      if (Date.now() - last < SYNC_EVERY_MS) return;
      try {
        const res = await fetch(OFFLINE_DATA_URL, { credentials: "same-origin" });
        if (!res.ok) return;
        const cache = await caches.open(OFFLINE_DATA_CACHE);
        await cache.put(OFFLINE_DATA_URL, res);
        localStorage.setItem(OFFLINE_SYNCED_AT_KEY, String(Date.now()));
      } catch {
        // Weak connection: try again next time.
      }
    }

    // Let the page settle first; never compete with the user's own requests.
    const t = window.setTimeout(sync, 4000);
    window.addEventListener("online", sync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("online", sync);
    };
  }, []);

  return null;
}
