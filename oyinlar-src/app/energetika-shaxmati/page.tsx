import type { Metadata } from "next";
import EnergyChess from "@/components/shaxmat/EnergyChess";
import { BASE } from "@/lib/seo";

// Alohida ilova (EnergyVibe → Ilovalar): Milliy o'yinlar shabloni va navbar'i ishlatilmaydi.
const TITLE = "Energetika shaxmati — EnergyVibe";
const DESCRIPTION =
  "Klassik shaxmat energetika tarmog'ida: figura faqat generatorga ulangan bo'lsagina yuradi. Dispetcher markazini Blackout'ga soling! Kompyuterga qarshi, ikki kishilik yoki Telegram orqali onlayn.";
const URL = `${BASE}/energetika-shaxmati/`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    type: "website",
    siteName: "EnergyVibe",
    locale: "uz_UZ",
    url: URL,
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: `${BASE}/og.jpg`, width: 1200, height: 630 }],
  },
};

export default function Page() {
  return <EnergyChess />;
}
