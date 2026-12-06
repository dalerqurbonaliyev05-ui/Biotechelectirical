// Firebase ulanishi. Kalitlar FAQAT muhit o'zgaruvchilaridan (.env.local) olinadi; kodga yozilmaydi.
import { getApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type Auth, type User } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, type Firestore } from "firebase/firestore";

export interface FbConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  appId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}
export interface EmulatorCfg { host: string; firestorePort: number; authPort: number }
export interface FbHandle { app: FirebaseApp; auth: Auth; db: Firestore }

/** Muhit o'zgaruvchilari (Next.js build vaqtida joylanadi, shuning uchun to'g'ridan-to'g'ri o'qiladi). */
export function envFirebase(): { config: FbConfig; emulator?: EmulatorCfg } | null {
  const emu = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (emu) {
    return {
      config: { apiKey: apiKey || "demo-key", projectId: projectId || "demo-yuklama", authDomain: "localhost", appId: "demo" },
      emulator: { host: "127.0.0.1", firestorePort: 8080, authPort: 9099 },
    };
  }
  if (!apiKey || !projectId) return null;
  return {
    config: {
      apiKey,
      projectId,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    },
  };
}

export const firebaseConfigured = () => envFirebase() !== null;

const handles = new Map<string, FbHandle>();

export function openFirebase(config: FbConfig, emulator?: EmulatorCfg, name = "yuklama"): FbHandle {
  const hit = handles.get(name);
  if (hit) return hit;
  let app: FirebaseApp;
  try { app = getApp(name); } catch { app = initializeApp(config, name); }
  const auth = getAuth(app);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true, ...(emulator ? { experimentalForceLongPolling: false } : {}) });
  if (emulator) {
    connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulator.host, emulator.firestorePort);
  }
  const h = { app, auth, db };
  handles.set(name, h);
  return h;
}

const signing = new WeakMap<FbHandle, Promise<User>>();

/** Anonim kirish (sahifa yangilansa shu foydalanuvchi qaytadi). Bir vaqtda bir necha chaqiruv bitta foydalanuvchi yaratadi. */
export function ensureUser(h: FbHandle): Promise<User> {
  let p = signing.get(h);
  if (!p) {
    p = new Promise<User>((resolve, reject) => {
      const off = onAuthStateChanged(h.auth, (u) => {
        if (u) { off(); resolve(u); }
      }, reject);
      if (!h.auth.currentUser) signInAnonymously(h.auth).catch(reject);
    });
    signing.set(h, p);
  }
  return p;
}
