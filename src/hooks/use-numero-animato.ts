import { useEffect, useRef, useState } from "react";

/**
 * NUMERO CHE SCORRE: quando il valore cambia (es. dopo aver aggiunto una
 * spesa) il numero mostrato va dal vecchio al nuovo in un attimo, invece di
 * cambiare di scatto. Al primo disegno mostra subito il valore.
 *
 * Leggero: un solo requestAnimationFrame per meno di mezzo secondo, e solo
 * quando il valore cambia davvero. Con "Riduci movimento" niente animazione.
 */
export function useNumeroAnimato(valore: number, durata = 450): number {
  const [mostrato, setMostrato] = useState(valore);
  const attuale = useRef(valore);

  useEffect(() => {
    const da = attuale.current;
    if (da === valore) return;
    const fermo =
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (fermo) {
      attuale.current = valore;
      setMostrato(valore);
      return;
    }
    let raf = 0;
    const inizio = performance.now();
    const passo = (ora: number) => {
      const t = Math.min(1, (ora - inizio) / durata);
      const e = 1 - Math.pow(1 - t, 3);
      const v = Math.round((da + (valore - da) * e) * 100) / 100;
      attuale.current = v;
      setMostrato(v);
      if (t < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [valore, durata]);

  return mostrato;
}
