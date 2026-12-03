import { useEffect, useRef, useState } from "react";

/**
 * APERTURA DELL'APP
 *
 * Mentre l'app carica i dati: una bolla verde "liquida" che respira e, sotto,
 * un contatore che scorre velocissimo da 1.000.000 € a 0 €. Quando il
 * contatore è a zero e i dati sono pronti, la bolla si allarga fino a coprire
 * lo schermo e svanisce scoprendo l'app.
 *
 * Si vede una volta per apertura dell'app (non a ogni cambio di pagina). Con
 * "Riduci movimento" attivo non c'è animazione.
 */

const CHIAVE = "ct-apertura-vista";
const DA = 1_000_000;
const DURATA_CONTO = 1100;
const DURATA_USCITA = 520;

const formato = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 });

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
  useEffect(() => {
    if (!animando.current) {
      setMostrato(valore);
      return;
    }
    let raf = 0;
    const parti = () => {
      const inizio = performance.now();
      const passo = (ora: number) => {
        const t = Math.min(1, (ora - inizio) / durata);
        const e = 1 - Math.pow(1 - t, 4);
        setMostrato(Math.round(valore * e * 100) / 100);
        if (t < 1) raf = requestAnimationFrame(passo);
        else animando.current = false;
      };
      raf = requestAnimationFrame(passo);
    };
    window.addEventListener(EVENTO_FINE, parti, { once: true });
    return () => {
      window.removeEventListener(EVENTO_FINE, parti);
      cancelAnimationFrame(raf);
    };
  }, [valore, durata]);
  return mostrato;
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
  const [valore, setValore] = useState(DA);
  const [contato, setContato] = useState(false);
  const [uscita, setUscita] = useState(false);
  const fineRef = useRef(onFine);
  fineRef.current = onFine;

  // Il contatore: parte veloce e rallenta arrivando a zero.
  useEffect(() => {
    let raf = 0;
    const inizio = performance.now();
    const passo = (ora: number) => {
      const t = Math.min(1, (ora - inizio) / DURATA_CONTO);
      const e = 1 - Math.pow(1 - t, 3);
      setValore(Math.round(DA * (1 - e)));
      if (t < 1) raf = requestAnimationFrame(passo);
      else setContato(true);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Contatore a zero e dati pronti: la bolla si apre e scopre l'app.
  useEffect(() => {
    if (!contato || !pronta) return;
    setUscita(true);
    try {
      sessionStorage.setItem(CHIAVE, "1");
    } catch {
      /* nulla */
    }
    // Il numero in Home parte mentre la bolla si apre.
    const via = window.setTimeout(() => {
      conclusa = true;
      window.dispatchEvent(new Event(EVENTO_FINE));
    }, DURATA_USCITA / 2);
    const t = window.setTimeout(() => fineRef.current(), DURATA_USCITA);
    return () => {
      window.clearTimeout(via);
      window.clearTimeout(t);
    };
  }, [contato, pronta]);

  return (
    <div
      className={`apertura ${uscita ? "apertura-esce" : ""}`}
      role="status"
      aria-label="Caricamento di Conti in Tasca"
    >
      <div className="apertura-bolla" aria-hidden />
      <p className="apertura-conto" aria-hidden>
        {formato.format(valore)} <span>€</span>
      </p>
    </div>
  );
}
