import { RULES } from "@/lib/shaxmat/rules.config";
import { SIDE_NAME, type GameResult } from "@/lib/shaxmat/types";

/** O'yin tugaganda sarlavha va tushuntirish matni. */
export function resultText(res: GameResult): { title: string; detail: string } {
  const who = res.winner ? SIDE_NAME[res.winner] : null;
  const title = who ? `${who} g'alaba qozondi!` : "Durang";
  const loser = res.winner ? SIDE_NAME[res.winner === "w" ? "b" : "w"] : "";
  switch (res.reason) {
    case "mate":
      return { title, detail: `${loser} Dispetcheri xavfdan chiqa olmadi: klassik mat — Blackout.` };
    case "blackout-timer":
      return {
        title,
        detail: `${loser} Dispetcher markazi ${RULES.blackoutMoves} yurish ichida generatorga qayta ulanmadi — Blackout.`,
      };
    case "blackout-generator":
      return { title, detail: `${loser}da generator (IES/AES yoki Quyosh/Shamol) qolmadi — butun tarmoq o'chdi.` };
    case "blackout-stuck":
      return { title, detail: `${loser} Dispetcheri quvvatsiz va yura oladigan figura qolmadi — Blackout.` };
    case "move-limit": {
      const sc = res.score;
      const line = sc
        ? `Ta'minot: Janub ${sc.supply.w} MVt — Shimol ${sc.supply.b} MVt. Ishlab chiqarish: Janub ${sc.production.w} MVt — Shimol ${sc.production.b} MVt.`
        : "";
      return {
        title,
        detail: `${RULES.moveLimit} yurish tugadi. ${
          who ? `Ko'proq iste'molchini ta'minlagan tomon yutdi.` : "Ta'minot ham, ishlab chiqarish ham teng."
        } ${line}`.trim(),
      };
    }
    case "stalemate":
      return { title: "Durang", detail: "Pat: Dispetcher xavf ostida emas, lekin qonuniy yurish yo'q." };
    case "repetition":
      return { title: "Durang", detail: "Bir xil holat 3 marta takrorlandi." };
    case "fifty-move":
      return { title: "Durang", detail: "50 yurish davomida na olish, na montyor yurishi bo'ldi." };
    case "insufficient":
      return { title: "Durang", detail: "Mat qilish uchun figuralar yetarli emas." };
    case "mutual-blackout":
      return { title: "Durang", detail: "Ikkala tomon ham bir vaqtda to'liq o'chdi." };
    case "resign":
      return { title, detail: `${loser} taslim bo'ldi.` };
    case "timeout":
      return { title, detail: `${loser}ning vaqti tugadi.` };
    case "agreement":
      return { title: "Durang", detail: "Durang taklifi qabul qilindi." };
  }
}
