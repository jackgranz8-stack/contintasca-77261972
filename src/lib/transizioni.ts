/**
 * TRANSIZIONI TRA LE PAGINE (view transitions del browser)
 *
 * Passando da una sezione all'altra la pagina scivola di lato: verso sinistra
 * se si va "avanti" nella barra (Home → Storico → Budget → Scadenze → Profilo),
 * verso destra se si torna indietro. Il browser fotografa le due pagine e
 * anima solo le foto: costa pochissimo e non rallenta l'app.
 *
 * Nessuna transizione:
 * - se cambiano solo i filtri (stessa pagina);
 * - sul computer (la grafica senza accelerazione la renderebbe a scatti);
 * - con "Riduci movimento" attivo.
 */
import { DESKTOP_QUERY } from "@/hooks/use-desktop";

const ORDINE = ["/", "/storico", "/budget", "/scadenze", "/profilo"];

const posizione = (percorso: string) => {
  if (percorso === "/") return 0;
  const i = ORDINE.findIndex((p) => p !== "/" && percorso.startsWith(p));
  return i < 0 ? ORDINE.length : i;
};

export function tipiTransizione(info: {
  fromLocation?: { pathname: string } | undefined;
  toLocation: { pathname: string };
  pathChanged: boolean;
}): string[] | false {
  if (!info.pathChanged || !info.fromLocation || typeof window === "undefined") return false;
  if (window.matchMedia(DESKTOP_QUERY).matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const da = posizione(info.fromLocation.pathname);
  const a = posizione(info.toLocation.pathname);
  return [a >= da ? "avanti" : "indietro"];
}
