// Ranglar, shtrix-naqshlar (rang ko'rlar uchun) va birlik ikonkalari. Barchasi shu o'yinga xos.
import { UNITS } from "../engine/config";
import type { UnitKind } from "../engine/types";

export const FIRM_COLORS = ["#ff9a2e", "#3b9bff", "#3ddc97", "#c78bff"];
export const FIRM_SHORT = ["A", "B", "C", "D"];

/** Qatlam tartibi (merit order): arzonlari pastda. */
export const KIND_RANK: Record<UnitKind, number> = { sun: 0, wind: 1, aes: 2, ges: 3, pgu: 4, ies: 5, bess: 6, gtu: 7 };

export type PatternId = string;
export const patId = (firm: number, kind: UnitKind): PatternId => `yj-p-${firm}-${kind}`;

/** Har bir birlik turi uchun shtrix: rang firmani, naqsh turni bildiradi. */
function Overlay({ kind, c }: { kind: UnitKind; c: string }) {
  const s = { stroke: c, strokeWidth: 1.4, fill: "none" } as const;
  switch (kind) {
    case "ies": return <path d="M0 0H8V8H0Z" fill={c} opacity={0.0} />;
    case "pgu": return <path d="M-1 7 7 -1M3 9 9 3M-3 5 5 -3" {...s} />;
    case "gtu": return <g fill={c}><circle cx="2" cy="2" r="1.1" /><circle cx="6" cy="6" r="1.1" /></g>;
    case "ges": return <path d="M0 2H8M0 6H8" {...s} />;
    case "sun": return <path d="M-1 7 7 -1M3 9 9 3M-3 5 5 -3M1 -1 9 7M-1 3 5 9" {...s} />;
    case "wind": return <path d="M2 0V8M6 0V8" {...s} />;
    case "bess": return <g fill={c}><rect x="0" y="0" width="4" height="4" /><rect x="4" y="4" width="4" height="4" /></g>;
    case "aes": return <path d="M0 8 8 0" {...s} strokeWidth={2.2} />;
  }
}

export function PatternDefs({ nFirms }: { nFirms: number }) {
  const kinds = Object.keys(UNITS) as UnitKind[];
  return (
    <defs>
      {Array.from({ length: nFirms }).flatMap((_, f) =>
        kinds.map((k) => (
          <pattern key={`${f}-${k}`} id={patId(f, k)} width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={FIRM_COLORS[f]} opacity={k === "ies" || k === "aes" ? 0.9 : 0.62} />
            <Overlay kind={k} c="rgba(8,13,31,0.75)" />
          </pattern>
        )),
      )}
      <pattern id="yj-short" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="7" height="7" fill="rgba(255,60,80,0.35)" />
        <path d="M0 0V7" stroke="#ff4d5e" strokeWidth="2.4" />
      </pattern>
      <pattern id="yj-surplus" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width="7" height="7" fill="rgba(150,160,185,0.25)" />
        <path d="M0 0V7" stroke="#8a95b5" strokeWidth="1.6" />
      </pattern>
      <pattern id="yj-charge" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="rgba(90,200,255,0.22)" />
        <circle cx="3" cy="3" r="1.2" fill="#5ac8ff" />
      </pattern>
      <pattern id="yj-win-bad" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="rgba(255,77,94,0.3)" />
        <path d="M0 0V6" stroke="#ff4d5e" strokeWidth="1.6" />
      </pattern>
    </defs>
  );
}

const ICON: Record<UnitKind, string> = {
  ies: "M3 21V11l5 3v-3l5 3V5h3v16zM18 9h3v12h-3z",
  pgu: "M4 21V9h5v12zM11 21V4h4v17zM17 21v-8h4v8z",
  gtu: "M12 2c1 4.5 6 5.5 6 11a6 6 0 0 1-12 0c0-2.2 1-3.5 2.2-4.6.2 1.8 1 2.8 2 2.8C10 8.5 10 5 12 2z",
  ges: "M2 7h20v4H2zM5 11v7M10 11v7M15 11v7M20 11v7M2 21c2-1.6 3.3-1.6 5 0s3 1.6 5 0 3.3-1.6 5 0 3 1.6 5 0",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  wind: "M12 11a1.6 1.6 0 1 0 0 .1zM12 11V3.5M12 11l6.6 3.8M12 11l-6.6 3.8M11 12.5 10 22h4l-1-9.5",
  bess: "M3 8h16v10H3zM19 11h2v4h-2zM6 11v4M9 11v4M12 11v4",
  aes: "M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 4c5 0 9 3.6 9 8s-4 8-9 8-9-3.600-9-8 4-8 9-8zM4.600 7.500C8.200 4.400 15 7 19.400 16.500M19.400 7.500C15.800 4.400 9 7 4.600 16.500",
};

export function UnitIcon({ kind, size = 18, color = "currentColor" }: { kind: UnitKind; size?: number; color?: string }) {
  const filled = kind === "ies" || kind === "pgu" || kind === "gtu" || kind === "bess";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICON[kind]} fill={filled ? color : "none"} stroke={color} strokeWidth={filled ? 0.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** O'yin ikonkasi (o'zimiz chizgan): kunlik yuklama egri chizig'i va stack. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#121b3b" stroke="#27345f" />
      <path d="M5 25V19h3v6zM9 25v-9h3v9zM13 25V13h3v12zM17 25v-7h3v7zM21 25v-11h3v11zM25 25v-6h3v6z" fill="#3b9bff" opacity=".85" />
      <path d="M5 17c3-5 6-8 9-8s5 4 8 4 4-5 6-7" fill="none" stroke="#ff9a2e" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
