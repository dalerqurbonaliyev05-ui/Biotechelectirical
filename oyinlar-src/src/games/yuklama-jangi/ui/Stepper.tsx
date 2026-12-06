"use client";
import s from "./yuklama.module.css";

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <span className={s.stepper} role="group" aria-label={label}>
      <button type="button" aria-label={`${label}: kamaytirish`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <span aria-live="polite">{value}</span>
      <button type="button" aria-label={`${label}: oshirish`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}
