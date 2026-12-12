"use client";
import { useEffect, useRef } from "react";
import s from "./EnergyChess.module.css";

/** Native <dialog>: fokus tuzog'i, Esc bilan yopish va orqa fon brauzer tomonidan boshqariladi. */
export default function Modal({
  open,
  onClose,
  title,
  wide,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`${s.dialog} ${wide ? s.dialogWide : ""}`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
    >
      {open && (
        <div className={s.dialogBody}>
          <div className={s.dialogHead}>
            <h2>{title}</h2>
            <button type="button" className={s.iconBtn} onClick={onClose} aria-label="Yopish">
              ✕
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
