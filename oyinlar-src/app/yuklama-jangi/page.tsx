import type { Metadata } from "next";
import YuklamaJangi from "@/src/games/yuklama-jangi/ui/YuklamaJangi";
import { BASE } from "@/lib/seo";

// Alohida ilova (EnergyVibe → Ilovalar): Milliy o'yinlar shabloni va navbar'i ishlatilmaydi.
const TITLE = "Yuklama Jangi — EnergyVibe";
const DESCRIPTION =
  "Sutkalik yuklama grafigi taxtasidagi energetik strategiya o'yini: stansiyalar sotib oling, ish oynalarini rejalashtiring, narx merit order bo'yicha shakllanadi. Kompyuterga qarshi, bir qurilmada yoki sinf xonasida.";
const URL = `${BASE}/yuklama-jangi/`;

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
  return <YuklamaJangi />;
}
