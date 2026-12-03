import { useEffect, useRef, useState } from "react";
import { useNumeroAnimato } from "@/hooks/use-numero-animato";

/**
 * APERTURA DELL'APP
 *
 * Mentre l'app carica i dati: una bolla verde "liquida" che respira. Quando i
 * dati sono pronti la bolla si allarga fino a coprire lo schermo e svanisce
 * scoprendo l'app, mentre in Home lo speso del mese sale da 0 al valore vero.
 * La bolla resta almeno un attimo (MINIMO), così non è un lampo.
 *
 * Si vede una volta per apertura dell'app (non a ogni cambio di pagina). Con
 * "Riduci movimento" attivo non c'è animazione.
 */

const CHIAVE = "ct-apertura-vista";
const MINIMO = 450;
const DURATA_USCITA = 520;

/** Avvisa chi aspetta la fine dell'apertura (il numero in Home che sale). */
const EVENTO_FINE = "ct-apertura-fine";
let decisione: boolean | null = null;
let conclusa = false;

/**
 * L'apertura ci sarà in questo avvio? Deciso una volta sola sul dispositivo,
 * così la Home sa già dal primo disegno se aspettarla.
 */
export function aperturaPrevista(): boolean {
  if (typeof window === "undefined") return false;
  if (decisione === null) {
    const p = window.location.pathname;
    decisione = aperturaDaMostrare() && !p.startsWith("/auth") && !p.startsWith("/reset");
  }
  return decisione;
}

const inCorso = () => aperturaPrevista() && !conclusa;

/**
 * Numero che, alla fine dell'apertura, sale da 0 al valore vero (una volta).
 * Senza apertura in corso mostra subito il valore.
 */
export function useNumeroDopoApertura(valore: number, durata = 800): number {
  const [mostrato, setMostrato] = useState(() => (inCorso() ? 0 : valore));
  const animando = useRef(inCorso());
  // Valore sempre aggiornato: se i dati cambiano durante la salita, il numero
  // arriva comunque a quello giusto (prima restava bloccato a 0).
  const obiettivo = useRef(valore);
  obiettivo.current = valore;
  const [, ridisegna] = useState(0);
  useEffect(() => {
    if (!animando.current) return;
    let raf = 0;
    const parti = () => {
      const inizio = performance.now();
      const passo = (ora: number) => {
        const t = Math.min(1, (ora - inizio) / durata);
        const e = 1 - Math.pow(1 - t, 4);
        setMostrato(Math.round(obiettivo.current * e * 100) / 100);
        if (t < 1) raf = requestAnimationFrame(passo);
        else {
          animando.current = false;
          ridisegna((n) => n + 1);
        }
      };
      raf = requestAnimationFrame(passo);
    };
    // L'apertura potrebbe essere già finita (o saltata): si parte subito.
    if (conclusa) parti();
    else window.addEventListener(EVENTO_FINE, parti, { once: true });
    return () => {
      window.removeEventListener(EVENTO_FINE, parti);
      cancelAnimationFrame(raf);
    };
  }, [durata]);

  const fluido = useNumeroAnimato(valore);
  return animando.current ? mostrato : fluido;
}

/** Chiude l'apertura per tutti (anche se la bolla sparisce senza animazione). */
function concludi() {
  if (conclusa) return;
  conclusa = true;
  window.dispatchEvent(new Event(EVENTO_FINE));
}

/** Vero se l'apertura va mostrata (prima volta in questa sessione, movimento ok). */
export function aperturaDaMostrare(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (sessionStorage.getItem(CHIAVE)) return false;
  } catch {
    /* sessionStorage non disponibile: si mostra comunque */
  }
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Apertura({ pronta, onFine }: { pronta: boolean; onFine: () => void }) {
  const [attesaFatta, setAttesaFatta] = useState(false);
  const [uscita, setUscita] = useState(false);
  const fineRef = useRef(onFine);
  fineRef.current = onFine;

  // La bolla resta almeno MINIMO millisecondi.
  useEffect(() => {
    const t = window.setTimeout(() => setAttesaFatta(true), MINIMO);
    return () => {
      window.clearTimeout(t);
      // Bolla tolta prima del tempo (es. schermata di accesso): il numero in
      // Home non deve restare in attesa per sempre.
      concludi();
    };
  }, []);

  // Dati pronti (e tempo minimo passato): la bolla si apre e scopre l'app.
  useEffect(() => {
    if (!attesaFatta || !pronta) return;
    setUscita(true);
    try {
      sessionStorage.setItem(CHIAVE, "1");
    } catch {
      /* nulla */
    }
    // Il numero in Home parte mentre la bolla si apre.
    const via = window.setTimeout(concludi, DURATA_USCITA / 2);
    const t = window.setTimeout(() => fineRef.current(), DURATA_USCITA);
    return () => {
      window.clearTimeout(via);
      window.clearTimeout(t);
    };
  }, [attesaFatta, pronta]);

  return (
    <div
      className={`apertura ${uscita ? "apertura-esce" : ""}`}
      role="status"
      aria-label="Caricamento di Conti in Tasca"
    >
      <div className="apertura-bolla" aria-hidden />
    </div>
  );
}
