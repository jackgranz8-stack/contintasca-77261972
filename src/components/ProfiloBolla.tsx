import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useApp } from "@/lib/store";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { ProfiloContenuto } from "./ProfiloContenuto";

/*
 * BOLLA DEL PROFILO (solo telefono)
 *
 * Il Profilo non sta più nella barra in basso (al suo posto ci sono le
 * Scadenze): lo si apre da un cerchietto di vetro in alto a destra, con
 * l'iniziale del nome, come l'account nelle app Apple.
 *
 * - Al tocco la bolla si schiaccia e torna su con un piccolo rimbalzo (la
 *   "molla" delle animazioni iOS).
 * - Aprendola, la bolla si ALLARGA fino a coprire tutto lo schermo: è un
 *   cerchio che cresce dal punto in cui sta la bolla (clip-path), con dentro
 *   la pagina del Profilo. Chiudendo fa il percorso inverso e si richiude
 *   nella bolla.
 * - La "X" per chiudere sta esattamente dove c'era la bolla, così il gesto
 *   per aprire e quello per chiudere sono nello stesso punto.
 * - Il tasto "indietro" (Android, o lo swipe del browser) chiude la bolla
 *   invece di uscire dall'app.
 * - Chi ha chiesto movimenti ridotti la vede aprirsi e chiudersi con una
 *   semplice dissolvenza.
 * Su computer la bolla non c'è: il Profilo è nel menu laterale.
 */

type Fase = "chiuso" | "apertura" | "aperto" | "chiusura";

const DURATA_APERTURA = 560;
const DURATA_CHIUSURA = 440;

function movimentiRidotti() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function ProfiloBolla() {
  const { state } = useApp();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const bollaRef = useRef<HTMLButtonElement | null>(null);
  const [fase, setFase] = useState<Fase>("chiuso");
  const [cerchio, setCerchio] = useState({ x: 0, y: 0, r: 18, R: 1000 });
  const storiaRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const iniziale = state.profilo.nome.trim().charAt(0).toUpperCase() || "?";
  const aperta = fase !== "chiuso";
  useScrollLock(aperta);

  const apri = () => {
    const b = bollaRef.current?.getBoundingClientRect();
    if (!b) return;
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    // Raggio che copre tutto lo schermo partendo dalla bolla: la distanza
    // dall'angolo più lontano.
    const R = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    setCerchio({ x, y, r: b.width / 2, R: R + 8 });
    setFase("apertura");
    // Due fotogrammi: il primo disegna il cerchio piccolo, il secondo avvia
    // la transizione verso quello grande.
    requestAnimationFrame(() => requestAnimationFrame(() => setFase("aperto")));
    try {
      window.history.pushState({ ...(window.history.state ?? {}), profiloBolla: true }, "");
      storiaRef.current = true;
    } catch {
      storiaRef.current = false;
    }
  };

  const chiudiSubito = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setFase("chiusura");
    timerRef.current = window.setTimeout(
      () => setFase("chiuso"),
      movimentiRidotti() ? 200 : DURATA_CHIUSURA,
    );
  }, []);

  /* La X: se avevamo aggiunto un passo alla cronologia, si torna indietro
     (e il popstate qui sotto chiude la bolla); altrimenti si chiude e basta. */
  const chiudi = () => {
    if (storiaRef.current) {
      storiaRef.current = false;
      window.history.back();
    } else {
      chiudiSubito();
    }
  };

  useEffect(() => {
    if (!aperta) return;
    const onPop = () => {
      storiaRef.current = false;
      chiudiSubito();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[data-overlay]")) chiudi();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
    // chiudi legge solo ref e funzioni stabili.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aperta, chiudiSubito]);

  /* Se dal Profilo si va altrove (es. "Accedi"), la bolla si chiude senza animazione. */
  const pathIniziale = useRef(pathname);
  useEffect(() => {
    if (pathname !== pathIniziale.current) {
      pathIniziale.current = pathname;
      storiaRef.current = false;
      setFase("chiuso");
    }
  }, [pathname]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const ridotti = movimentiRidotti();
  const grande = fase === "aperto";
  const clip = ridotti
    ? undefined
    : `circle(${grande ? cerchio.R : cerchio.r}px at ${cerchio.x}px ${cerchio.y}px)`;
  const transizione = ridotti
    ? "opacity 200ms ease"
    : fase === "chiusura"
      ? `clip-path ${DURATA_CHIUSURA}ms cubic-bezier(0.4, 0, 0.2, 1)`
      : `clip-path ${DURATA_APERTURA}ms cubic-bezier(0.32, 0.72, 0, 1)`;

  return (
    <>
      <button
        ref={bollaRef}
        type="button"
        onClick={apri}
        aria-label="Apri il profilo"
        aria-expanded={aperta}
        className="profilo-bolla desk:hidden"
        data-nascosta={aperta || undefined}
      >
        <span className="profilo-bolla-lettera">{iniziale}</span>
      </button>

      {aperta &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="profilo-velo"
            role="dialog"
            aria-modal="true"
            aria-label="Profilo"
            style={{
              clipPath: clip,
              WebkitClipPath: clip,
              opacity: ridotti ? (grande ? 1 : 0) : 1,
              transition: transizione,
            }}
          >
            <div
              data-scroll-lock-allow
              className={`profilo-velo-scorre safe-x pb-nav ${grande ? "is-pronto" : ""}`}
            >
              <div className="mx-auto w-full max-w-[430px] pt-[calc(env(safe-area-inset-top,0px)+var(--aria-alta))]">
                <ProfiloContenuto />
              </div>
            </div>
            {/* La X nello stesso punto della bolla. */}
            <button
              type="button"
              onClick={chiudi}
              aria-label="Chiudi il profilo"
              className="profilo-bolla profilo-bolla-chiudi"
              style={{ opacity: grande ? 1 : 0 }}
            >
              <X size={18} strokeWidth={2.2} />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
