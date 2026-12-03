import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useApp } from "@/lib/store";
import { useIsDesktop } from "@/hooks/use-desktop";

const SOGLIA = 70;
const MASSIMO = 110;

/**
 * TIRA GIÙ PER AGGIORNARE
 *
 * In cima alla pagina, trascinando verso il basso scende una bollicina verde;
 * oltre la soglia, lasciando, l'app riscarica i dati dal server. Leggero: si
 * aggiorna solo lo spostamento della bollicina, mai la pagina.
 * Solo sul telefono e mai con un foglio aperto.
 */
export function TiraPerAggiornare() {
  const desk = useIsDesktop();
  const { retryLoad, syncing } = useApp();
  const [tiro, setTiro] = useState(0);
  const [aggiorna, setAggiorna] = useState(false);
  const inizio = useRef<number | null>(null);
  const tiroRef = useRef(0);

  useEffect(() => {
    if (desk) return;
    const bloccato = () =>
      window.scrollY > 0 ||
      document.documentElement.hasAttribute("data-foglio-aperto") ||
      !!document.querySelector("[data-overlay]");
    const start = (e: TouchEvent) => {
      inizio.current = !bloccato() && e.touches.length === 1 ? e.touches[0]!.clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (inizio.current === null) return;
      const dy = e.touches[0]!.clientY - inizio.current;
      if (dy <= 0 || window.scrollY > 0) {
        tiroRef.current = 0;
        setTiro(0);
        return;
      }
      // Resistenza crescente, come un elastico.
      const v = Math.min(MASSIMO, dy * 0.55);
      tiroRef.current = v;
      setTiro(v);
    };
    const end = () => {
      if (inizio.current === null) return;
      inizio.current = null;
      if (tiroRef.current >= SOGLIA) {
        setAggiorna(true);
        if ("vibrate" in navigator) navigator.vibrate?.(8);
        retryLoad();
      }
      tiroRef.current = 0;
      setTiro(0);
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [desk, retryLoad]);

  // Resta visibile mentre sincronizza (almeno un attimo, per non lampeggiare).
  useEffect(() => {
    if (!aggiorna || syncing) return;
    const t = window.setTimeout(() => setAggiorna(false), 500);
    return () => window.clearTimeout(t);
  }, [aggiorna, syncing]);

  if (desk) return null;
  const y = aggiorna ? SOGLIA : tiro;
  if (y <= 0) return null;
  return (
    <div
      className="tira-bolla"
      data-gira={aggiorna}
      aria-hidden
      style={{
        transform: `translateY(${y}px) scale(${Math.min(1, 0.4 + y / SOGLIA / 1.6)})`,
        opacity: Math.min(1, y / 40),
        transition: tiro > 0 ? "none" : "transform 420ms cubic-bezier(0.34,1.4,0.64,1)",
      }}
    >
      <RefreshCw size={18} style={{ transform: `rotate(${y * 3}deg)` }} />
    </div>
  );
}
