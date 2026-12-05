import EnergyChess from "@/components/shaxmat/EnergyChess";
import { meta } from "@/lib/seo";

export const metadata = meta(
  "/energetika-shaxmati/",
  "Energetika shaxmati",
  "Klassik shaxmat energetika tarmog'ida: figura faqat generatorga ulangan bo'lsagina yuradi. Dispetcher markazini Blackout'ga soling! Kompyuterga qarshi yoki ikki kishilik.",
);

export default function Page() {
  return <EnergyChess />;
}
