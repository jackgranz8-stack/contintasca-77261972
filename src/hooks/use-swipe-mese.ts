import { useRef } from "react";

/**
 * SWIPE TRA I MESI su una card: trascinando a destra si va al mese prima,
 * a sinistra al mese dopo. La card segue il dito (solo transform, nessun
 * re-render durante il gesto) e torna al suo posto con una molla.
 * Lo scorrimento verticale della pagina resta libero (touch-action: pan-y).
 */
export function useSwipeMese({
  onPrecedente,
  onSuccessivo,
  puoPrecedente,
  puoSuccessivo,
}: {
  onPrecedente: () => void;
  onSuccessivo: () => void;
  puoPrecedente: boolean;
  puoSuccessivo: boolean;
}) {
  const inizio = useRef<{ x: number; y: number } | null>(null);
  const orizzontale = useRef<boolean | null>(null);
  const dx = useRef(0);

  const sposta = (el: HTMLElement, x: number, trascina: boolean) => {
    el.dataset["trascina"] = trascina ? "true" : "false";
    el.style.transform = x === 0 ? "" : `translate3d(${x}px,0,0)`;
  };

  return {
    className: "swipe-mese",
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => {
      const t = e.touches[0];
      if (!t || e.touches.length > 1) return;
      inizio.current = { x: t.clientX, y: t.clientY };
      orizzontale.current = null;
      dx.current = 0;
    },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => {
      const p = inizio.current;
      const t = e.touches[0];
      if (!p || !t) return;
      const x = t.clientX - p.x;
      const y = t.clientY - p.y;
      if (orizzontale.current === null) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        orizzontale.current = Math.abs(x) > 1.5 * Math.abs(y);
      }
      if (!orizzontale.current) return;
      const bloccato = (x > 0 && !puoPrecedente) || (x < 0 && !puoSuccessivo);
      // Oltre il limite (es. mese futuro) la card fa solo una piccola resistenza.
      dx.current = bloccato ? x * 0.15 : x * 0.6;
      sposta(e.currentTarget, dx.current, true);
    },
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => {
      const el = e.currentTarget;
      const x = dx.current;
      inizio.current = null;
      dx.current = 0;
      if (orizzontale.current && Math.abs(x) > 40) {
        if (x > 0 && puoPrecedente) onPrecedente();
        if (x < 0 && puoSuccessivo) onSuccessivo();
      }
      orizzontale.current = null;
      sposta(el, 0, false);
    },
    onTouchCancel: (e: React.TouchEvent<HTMLElement>) => {
      inizio.current = null;
      dx.current = 0;
      orizzontale.current = null;
      sposta(e.currentTarget, 0, false);
    },
  };
}
