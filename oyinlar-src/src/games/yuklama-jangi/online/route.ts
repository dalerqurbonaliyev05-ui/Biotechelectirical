"use client";
// Hash-marshrut: #sinf, #sinf/KOD, #sinf/KOD/ekran. Firebase'ni import qilmaydi (asosiy bundle yengil qolsin).
import { useSyncExternalStore } from "react";

export interface Route { inClass: boolean; code: string | null; screen: boolean }
const OFF: Route = { inClass: false, code: null, screen: false };

function parseHash(h: string): Route {
  if (!h.startsWith("#sinf")) return OFF;
  const m = /^#sinf(?:\/([A-Za-z0-9]{4,8}))?(?:\/(ekran))?/.exec(h);
  return { inClass: true, code: m?.[1] ? m[1].toUpperCase() : null, screen: m?.[2] === "ekran" };
}
let lastHash = "";
let lastRoute: Route = OFF;
function snapshot(): Route {
  const h = typeof window === "undefined" ? "" : window.location.hash;
  if (h !== lastHash) { lastHash = h; lastRoute = parseHash(h); }
  return lastRoute;
}
const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, () => OFF);
}
export function goClass(code?: string | null, screen = false) {
  window.location.hash = code ? `#sinf/${code}${screen ? "/ekran" : ""}` : "#sinf";
}
export function leaveClass() {
  history.replaceState(null, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
