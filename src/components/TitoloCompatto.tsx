import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useIsDesktop } from "@/hooks/use-desktop";

/**
 * TITOLO GRANDE CHE DIVENTA PICCOLO (come in Impostazioni e Mail su iPhone)
 *
 * Quando il titolo della pagina esce dallo schermo scorrendo, in alto compare
 * una piccola pillola di vetro con lo stesso titolo. Un solo osservatore
 * (IntersectionObserver): nessun calcolo a ogni scorrimento.
 * Solo sul telefono.
 */
export function TitoloCompatto() {
  const desk = useIsDesktop();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [titolo, setTitolo] = useState("");
  const [visibile, setVisibile] = useState(false);

  useEffect(() => {
    setVisibile(false);
    if (desk || typeof IntersectionObserver === "undefined") return;
    let osservatore: IntersectionObserver | null = null;
    // Aspetta che la nuova pagina sia disegnata prima di cercarne il titolo.
    const t = window.setTimeout(() => {
      const h1 = document.querySelector<HTMLElement>(".app-content h1");
      if (!h1) return;
      setTitolo(h1.textContent?.trim() ?? "");
      osservatore = new IntersectionObserver(
        ([voce]) => setVisibile(!!voce && !voce.isIntersecting && voce.boundingClientRect.top < 0),
        { rootMargin: "-40px 0px 0px 0px" },
      );
      osservatore.observe(h1);
    }, 120);
    return () => {
      window.clearTimeout(t);
      osservatore?.disconnect();
    };
  }, [pathname, desk]);

  if (desk || !titolo) return null;
  return (
    <div className="barra-titolo" data-visibile={visibile} aria-hidden>
      {titolo}
    </div>
  );
}
