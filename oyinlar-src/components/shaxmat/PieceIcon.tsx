import type { Color } from "@/lib/shaxmat/types";

/**
 * Energetika figuralarining o'zimizda chizilgan SVG belgilari (64×64).
 * Hech qanday tashqi rasm yoki Unicode shaxmat belgilari ishlatilmaydi.
 */

interface Palette {
  main: string;
  dark: string;
  light: string;
}

export const PALETTE: Record<Color, Palette> = {
  // Janub tarmog'i — to'q sariq
  w: { main: "#ff9a2e", dark: "#5e2a00", light: "#ffe0b0" },
  // Shimol tarmog'i — ko'k
  b: { main: "#3b9bff", dark: "#06254f", light: "#bfe0ff" },
};

const SW = 2.4;

function Pawn({ p }: { p: Palette }) {
  // Elektromontyor brigadasi: kaska kiygan montyor
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M14 58C14 46 21 39 32 39C43 39 50 46 50 58Z" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <path d="M24 46V58M40 46V58" stroke={p.light} strokeWidth={3} />
      <circle cx="32" cy="35" r="7.5" fill={p.light} stroke={p.dark} strokeWidth={SW} />
      <path d="M17 32C17 21 24 14 32 14C40 14 47 21 47 32Z" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <rect x="12" y="30" width="40" height="5.5" rx="2.75" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <rect x="28" y="12" width="8" height="18" rx="2" fill={p.light} stroke={p.dark} strokeWidth={2} />
    </g>
  );
}

function Knight({ p }: { p: Palette }) {
  // Transformator: bak, radiator qovurg'alari, 3 ta izolyator
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {[19, 29, 39].map((x) => (
        <g key={x}>
          <rect x={x} y="14" width="7" height="17" rx="2" fill={p.light} stroke={p.dark} strokeWidth={2} />
          <path d={`M${x} 19H${x + 7}M${x} 24H${x + 7}`} stroke={p.dark} strokeWidth={1.6} />
          <circle cx={x + 3.5} cy="12" r="2.4" fill={p.dark} />
        </g>
      ))}
      <rect x="11" y="30" width="42" height="24" rx="4" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <path d="M17 34V50M23 34V50M41 34V50M47 34V50" stroke={p.dark} strokeOpacity=".45" strokeWidth={1.8} />
      <path d="M33.5 33L27 43.5H32L30 52L38 40.5H33Z" fill={p.light} stroke={p.dark} strokeWidth={1.8} />
      <rect x="9" y="54" width="46" height="4.5" rx="2" fill={p.dark} />
    </g>
  );
}

function Bishop({ p }: { p: Palette }) {
  // Quyosh va shamol stansiyasi: shamol turbinasi + quyosh paneli + quyosh
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <circle cx="51" cy="13" r="5.5" fill="#ffd23f" stroke={p.dark} strokeWidth={2} />
      <path d="M51 3.5V5M51 21V22.5M41.5 13H43M59 13H60.5" stroke={p.dark} strokeWidth={2} />
      <path d="M25 29L27.2 29L29 57L22.6 57Z" fill={p.light} stroke={p.dark} strokeWidth={2} />
      {[0, 120, 240].map((a) => (
        <path
          key={a}
          transform={`rotate(${a} 26 27)`}
          d="M26 25.2Q22.6 14 26 4.5Q29.4 14 26 25.2Z"
          fill={p.main}
          stroke={p.dark}
          strokeWidth={2}
        />
      ))}
      <circle cx="26" cy="27" r="3.2" fill={p.dark} />
      <path d="M36 42H57L54 57H33Z" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <path d="M36.7 49.5H55.5M34.9 53.5L38 42M43 42L41.6 57M50 42L48.6 57" stroke={p.dark} strokeOpacity=".55" strokeWidth={1.6} />
    </g>
  );
}

function Rook({ p }: { p: Palette }) {
  // Magistral LEP: panjarali tayanch, traversalar, simlar
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M32 4V16" stroke={p.dark} strokeWidth={SW} />
      <rect x="19" y="14" width="26" height="4.5" rx="2" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <rect x="11" y="25" width="42" height="4.5" rx="2" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <path d="M22 58L28.5 18H35.5L42 58Z" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <path d="M25.5 40H38.5M24 49H40M27.5 29L38 40M36.5 29L26 40M26 40L39.5 49M38 40L24.5 49" stroke={p.dark} strokeWidth={1.7} />
      <path d="M13 29.5V36M51 29.5V36M21 18.5V24M43 18.5V24" stroke={p.dark} strokeWidth={2.2} />
      <circle cx="13" cy="38" r="2" fill={p.dark} />
      <circle cx="51" cy="38" r="2" fill={p.dark} />
      <circle cx="21" cy="26" r="1.8" fill={p.dark} />
      <circle cx="43" cy="26" r="1.8" fill={p.dark} />
      <rect x="16" y="56.5" width="32" height="5" rx="2.2" fill={p.dark} />
    </g>
  );
}

function Queen({ p }: { p: Palette }) {
  // IES/AES: sovutish minorasi, bug' va chaqmoq
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <circle cx="24" cy="10" r="5.2" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <circle cx="33" cy="7" r="6" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <circle cx="43" cy="11" r="4.6" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <path
        d="M12 58C21 53 24.5 43 24.5 35C24.5 28 20.5 22.5 17.5 16.5H46.5C43.5 22.5 39.5 28 39.5 35C39.5 43 43 53 52 58Z"
        fill={p.main}
        stroke={p.dark}
        strokeWidth={SW}
      />
      <path d="M21 24H43M24.6 33H39.4" stroke={p.dark} strokeOpacity=".4" strokeWidth={1.8} />
      <path d="M34 27L27.5 40H32.5L30 53L38.5 37.5H33.5Z" fill={p.light} stroke={p.dark} strokeWidth={1.9} />
    </g>
  );
}

function King({ p }: { p: Palette }) {
  // Dispetcher markazi: monitor, signal chizig'i, antenna
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M32 13V5.5" stroke={p.dark} strokeWidth={SW} />
      <circle cx="32" cy="5" r="2.8" fill={p.light} stroke={p.dark} strokeWidth={2} />
      <path d="M24.5 7.5Q20.5 5 24.5 2.5M39.5 7.5Q43.5 5 39.5 2.5" stroke={p.dark} strokeWidth={1.8} fill="none" />
      <rect x="9" y="13" width="46" height="32" rx="5" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <rect x="14" y="18" width="36" height="22" rx="2.5" fill={p.dark} />
      <path d="M17 31H23L26 22.5L30.5 37L34.5 26L37 31H47" fill="none" stroke={p.light} strokeWidth={2.4} />
      <rect x="27" y="45" width="10" height="6" fill={p.main} stroke={p.dark} strokeWidth={2} />
      <rect x="17" y="51" width="30" height="7" rx="3.5" fill={p.main} stroke={p.dark} strokeWidth={SW} />
    </g>
  );
}

function Relay({ p }: { p: Palette }) {
  // Rele himoyasi: korpus + qalqon
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <rect x="10" y="12" width="44" height="42" rx="5" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <path d="M17 19H29M17 24H25" stroke={p.dark} strokeWidth={2.2} />
      <circle cx="46" cy="21" r="3" fill={p.light} stroke={p.dark} strokeWidth={1.8} />
      <path d="M32 27L44 31V38C44 45 38.5 49.5 32 52.5C25.5 49.5 20 45 20 38V31Z" fill={p.dark} />
      <path d="M33.5 32L28 41H32L30.8 47.5L37 38.5H33Z" fill={p.light} />
      <rect x="15" y="54" width="7" height="5" rx="1.5" fill={p.dark} />
      <rect x="42" y="54" width="7" height="5" rx="1.5" fill={p.dark} />
    </g>
  );
}

function Battery({ p }: { p: Palette }) {
  // Akkumulyator (BESS): batareya va zaryad darajasi
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <rect x="25" y="8" width="14" height="8" rx="2.5" fill={p.dark} />
      <rect x="12" y="15" width="40" height="43" rx="6" fill={p.main} stroke={p.dark} strokeWidth={SW} />
      <rect x="18" y="22" width="28" height="7" rx="2" fill={p.light} stroke={p.dark} strokeWidth={1.6} />
      <rect x="18" y="32" width="28" height="7" rx="2" fill={p.light} stroke={p.dark} strokeWidth={1.6} />
      <rect x="18" y="42" width="28" height="7" rx="2" fill={p.light} fillOpacity=".4" stroke={p.dark} strokeWidth={1.6} />
      <path d="M33 23.5L28.5 30H32L30.5 37.5L36 29.5H32.5Z" fill={p.dark} />
    </g>
  );
}

const ICONS: Record<number, (props: { p: Palette }) => React.ReactElement> = {
  1: Pawn,
  2: Knight,
  3: Bishop,
  4: Rook,
  5: Queen,
  6: King,
  7: Relay,
  8: Battery,
};

export default function PieceIcon({
  kind,
  color,
  className,
  title,
}: {
  /** 1..8 (PAWN..BATTERY) */
  kind: number;
  color: Color;
  className?: string;
  title?: string;
}) {
  const Icon = ICONS[kind];
  if (!Icon) return null;
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <Icon p={PALETTE[color]} />
    </svg>
  );
}
