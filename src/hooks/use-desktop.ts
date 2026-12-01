import { useCallback, useSyncExternalStore } from "react";

/*
 * QUANDO L'APP SI CONSIDERA "DA COMPUTER"
 *
 * Non basta la larghezza: alcuni tablet e telefoni in orizzontale superano i
 * 1024px, ma si usano col dito. Per questo si chiede anche un puntatore
 * preciso (mouse o trackpad) capace di "passare sopra" gli elementi: è il
 * segno che dall'altra parte c'è un computer.
 *
 * La stessa regola vive in styles.css (variante "desk"): se la cambi qui,
 * cambiala anche lì, altrimenti CSS e componenti non sono d'accordo.
 */
export const DESKTOP_QUERY = "(min-width: 1024px) and (pointer: fine) and (hover: hover)";

/** Schermi da computer ampi: c'è spazio per un pannello laterale in più. */
export const DESKTOP_WIDE_QUERY = "(min-width: 1280px) and (pointer: fine) and (hover: hover)";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    // Sul server non c'è uno schermo: si parte dalla versione da telefono.
    () => false,
  );
}

/** Vero quando l'app gira su un computer (schermo largo + mouse). */
export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY);
}

/** Vero su computer con schermo ampio (da 1280px in su). */
export function useIsDesktopWide(): boolean {
  return useMediaQuery(DESKTOP_WIDE_QUERY);
}
