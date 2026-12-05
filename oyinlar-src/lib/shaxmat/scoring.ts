// 4) ISTE'MOLCHI KATAKLAR va ta'minlangan MVt hisobi.
import { RULES } from "./rules.config";
import { isAttacked } from "./attacks";
import { colorOf, parseSq } from "./board";
import type { Color } from "./types";

export type ConsumerKind = "city" | "factory";

export interface ConsumerCell {
  sq: number;
  mw: number;
  kind: ConsumerKind;
}

/** Config'dagi iste'molchi kataklar (config o'zgarsa, yangidan hisoblanadi). */
export function consumerCells(): ConsumerCell[] {
  const c = RULES.consumers;
  return [
    ...c.city.squares.map((n) => ({ sq: parseSq(n), mw: c.city.mw, kind: "city" as const })),
    ...c.factory.squares.map((n) => ({ sq: parseSq(n), mw: c.factory.mw, kind: "factory" as const })),
  ];
}

export interface CellSupply extends ConsumerCell {
  /** Katakni kim ta'minlayapti (null — hech kim) */
  owner: Color | null;
}

/**
 * Katak tomon tomonidan ta'minlangan, agar uni shu tomonning QUVVATLI figurasi egallagan bo'lsa,
 * yoki katak bo'sh va faqat shu tomonning quvvatli figuralari unga hujum qilayotgan bo'lsa.
 */
export function cellSupplies(board: number[], pw: Uint8Array): CellSupply[] {
  return consumerCells().map((cell) => {
    const p = board[cell.sq];
    let owner: Color | null = null;
    if (p !== 0) {
      if (pw[cell.sq]) owner = colorOf(p);
    } else {
      const w = isAttacked(board, cell.sq, "w", pw);
      const b = isAttacked(board, cell.sq, "b", pw);
      if (w && !b) owner = "w";
      else if (b && !w) owner = "b";
    }
    return { ...cell, owner };
  });
}

export interface SupplyTotals {
  w: number;
  b: number;
  cells: CellSupply[];
}

export function supplyTotals(board: number[], pw: Uint8Array): SupplyTotals {
  const cells = cellSupplies(board, pw);
  let w = 0;
  let b = 0;
  for (const c of cells) {
    if (c.owner === "w") w += c.mw;
    else if (c.owner === "b") b += c.mw;
  }
  return { w, b, cells };
}

/** Barcha iste'molchi kataklar yig'indisi (MVt) — panel uchun. */
export function totalConsumerMw(): number {
  return consumerCells().reduce((s, c) => s + c.mw, 0);
}
