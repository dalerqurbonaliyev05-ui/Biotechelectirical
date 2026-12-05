// Telegram Mini App (WebApp) bilan ishlash. Skript faqat Telegram ichida yuklanadi.
export interface TgWebApp {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready(): void;
  expand(): void;
  openTelegramLink?(url: string): void;
  colorScheme?: string;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  isVersionAtLeast?(v: string): boolean;
}

/** Ilova Telegram ichida: rang, suriladigan yopilishni o'chirish (figurani sudraganda ilova yopilib ketmasin). */
function setupMiniApp(app: TgWebApp): void {
  document.documentElement.classList.add("tg-mini");
  const safe = (fn: () => void): void => {
    try {
      fn();
    } catch {
      /* eski Telegram mijozi bu funksiyani bilmaydi */
    }
  };
  safe(() => app.ready());
  safe(() => app.expand());
  const v = (x: string): boolean => {
    try {
      return app.isVersionAtLeast ? app.isVersionAtLeast(x) : false;
    } catch {
      return false;
    }
  };
  if (v("6.1")) {
    safe(() => app.setHeaderColor?.("#0e1630"));
    safe(() => app.setBackgroundColor?.("#080d1f"));
  }
  if (v("7.7")) safe(() => app.disableVerticalSwipes?.());
}

/** Onlayn o'yin davom etayotganda tasodifan yopishdan oldin so'rash. */
export function setClosingConfirmation(on: boolean): void {
  const app = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;
  if (!app || !app.initData) return;
  try {
    if (app.isVersionAtLeast && !app.isVersionAtLeast("6.2")) return;
    if (on) app.enableClosingConfirmation?.();
    else app.disableClosingConfirmation?.();
  } catch {
    /* qo'llanmaydi */
  }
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
  if (window.Telegram?.WebApp?.initData) {
    setupMiniApp(window.Telegram.WebApp);
    return Promise.resolve(window.Telegram.WebApp);
  }
  loading ??= new Promise<TgWebApp | null>((resolve) => {
    const el = document.createElement("script");
    el.src = SRC;
    el.async = true;
    el.onload = () => {
      const app = window.Telegram?.WebApp ?? null;
      if (app && app.initData) {
        setupMiniApp(app);
        resolve(app);
      } else resolve(null);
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
