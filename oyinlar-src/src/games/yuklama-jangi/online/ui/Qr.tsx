"use client";
import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** QR kod (SVG, qrcode-generator). Aloqa kerak emas, brauzerning o'zida chiziladi. */
export default function Qr({ text, size = 200, label }: { text: string; size?: number; label?: string }) {
  const { n, dark } = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    const dark: [number, number][] = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) dark.push([r, c]);
    return { n, dark };
  }, [text]);
  const m = 3;
  return (
    <svg viewBox={`0 0 ${n + m * 2} ${n + m * 2}`} width={size} height={size} role="img" aria-label={label ?? "QR kod"} shapeRendering="crispEdges" style={{ background: "#fff", borderRadius: 10, display: "block" }}>
      {dark.map(([r, c]) => <rect key={`${r}-${c}`} x={c + m} y={r + m} width={1} height={1} fill="#0b1020" />)}
    </svg>
  );
}
