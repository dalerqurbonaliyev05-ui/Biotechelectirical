// Telegram Mini App (WebApp) bilan ishlash. Skript faqat Telegram ichida yuklanadi.
export interface TgWebApp {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready(): void;
  expand(): void;
  openTelegramLink?(url: string): void;
  colorScheme?: string;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

const SRC = "https://telegram.org/js/telegram-web-app.js";

/** Telegram ichida ochilganmi? (Telegram URL hash'iga `tgWebAppData` qo'shadi) */
export function looksLikeTelegram(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.location.hash.includes("tgWebAppData") || window.location.search.includes("tgWebAppData")) return true;
    if (window.sessionStorage.getItem("__telegram__initParams")) return true;
  } catch {
    /* sessionStorage yopiq */
  }
  return "TelegramWebviewProxy" in window;
}

let loading: Promise<TgWebApp | null> | null = null;

export function loadTelegram(): Promise<TgWebApp | null> {
  if (typeof window === "undefined" || !looksLikeTelegram()) return Promise.resolve(null);
  if (window.Telegram?.WebApp?.initData) return Promise.resolve(window.Telegram.WebApp);
  loading ??= new Promise<TgWebApp | null>((resolve) => {
    const el = document.createElement("script");
    el.src = SRC;
    el.async = true;
    el.onload = () => {
      const app = window.Telegram?.WebApp ?? null;
      if (app) {
        try {
          app.ready();
          app.expand();
        } catch {
          /* eski mijoz */
        }
      }
      resolve(app && app.initData ? app : null);
    };
    el.onerror = () => resolve(null);
    document.head.appendChild(el);
  });
  return loading;
}

/** Havoladan xona kodi: `?room=CODE` yoki Telegram `start_param`. */
export function roomFromLaunch(app: TgWebApp | null): string | null {
  const fromParam = app?.initDataUnsafe?.start_param;
  let fromQuery: string | null = null;
  if (typeof window !== "undefined") {
    try {
      fromQuery = new URLSearchParams(window.location.search).get("room");
    } catch {
      fromQuery = null;
    }
  }
  return fromQuery || fromParam || null;
}
