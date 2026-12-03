import { useRef } from "react";

/**
 * TIENI PREMUTO: dopo ~450 ms con il dito fermo chiama `onTieni` con il
 * punto toccato. Se il dito si muove (scorrimento, swipe) non succede nulla.
 * Il tocco che ha aperto il menu non diventa anche un clic.
 */
export function useTieniPremuto(onTieni: (x: number, y: number) => void, attivo = true) {
  const timer = useRef<number | null>(null);
  const partenza = useRef<{ x: number; y: number } | null>(null);
  const scattato = useRef(false);

  const annulla = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    partenza.current = null;
  };

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (!attivo || e.pointerType !== "touch") return;
      scattato.current = false;
      partenza.current = { x: e.clientX, y: e.clientY };
      const { clientX, clientY } = e;
      timer.current = window.setTimeout(() => {
        scattato.current = true;
        timer.current = null;
        if ("vibrate" in navigator) navigator.vibrate?.(10);
        onTieni(clientX, clientY);
      }, 450);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = partenza.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) annulla();
    },
    onPointerUp: annulla,
    onPointerCancel: annulla,
    onContextMenu: (e: React.MouseEvent) => {
      // Su telefono il menu del sistema non deve comparire sopra il nostro.
      if (attivo && scattato.current) e.preventDefault();
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (scattato.current) {
        e.preventDefault();
        e.stopPropagation();
        scattato.current = false;
      }
    },
  };
}
