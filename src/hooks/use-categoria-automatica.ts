import { useCallback, useMemo, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { categoriaPerDescrizione, fontiDescrizioni } from "@/lib/descrizioni";
import { categoriaDaAI } from "@/lib/categoriaAI";

/**
 * CATEGORIA AUTOMATICA DAL NOME (moduli di scadenze e ricorrenti)
 *
 * Stessa logica del foglio della spesa:
 * 1. se il nome è già stato usato (in una spesa, una ricorrente o una
 *    scadenza) si prende la categoria dell'ultima volta: istantaneo;
 * 2. altrimenti si chiede all'AI (lib/categoriaAI.ts), che ricorda le
 *    risposte già date.
 * Scatta quando si lascia il campo del nome, non a ogni lettera, e non
 * scavalca mai una categoria scelta a mano (scegliAMano).
 *
 * `giaDecisa`: vero quando si modifica qualcosa che esiste già, dove la
 * categoria è stata scelta in passato e non va toccata.
 */
export function useCategoriaAutomatica(setCategoria: (id: string) => void, giaDecisa = false) {
  const { state } = useApp();
  const decisa = useRef(giaDecisa);
  const ultimoTesto = useRef("");
  const [daAI, setDaAI] = useState(false);
  const fonti = useMemo(() => fontiDescrizioni(state), [state]);

  const proponi = useCallback(
    (testo: string) => {
      const chiave = testo.trim().toLowerCase();
      ultimoTesto.current = chiave;
      if (decisa.current || !chiave) return;
      const dallo = categoriaPerDescrizione(
        fonti,
        testo,
        state.categorie.map((c) => c.id),
      );
      if (dallo) {
        setCategoria(dallo);
        setDaAI(false);
        return;
      }
      void categoriaDaAI(testo, state.categorie).then((id) => {
        // La risposta arriva dopo: vale solo se nel frattempo non si è scelto
        // a mano e il nome è ancora quello chiesto.
        if (!id || decisa.current || ultimoTesto.current !== chiave) return;
        setCategoria(id);
        setDaAI(true);
      });
    },
    [fonti, state.categorie, setCategoria],
  );

  const scegliAMano = useCallback(
    (id: string) => {
      decisa.current = true;
      setDaAI(false);
      setCategoria(id);
    },
    [setCategoria],
  );

  return { proponi, scegliAMano, daAI };
}
