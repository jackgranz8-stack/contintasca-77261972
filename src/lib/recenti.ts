/**
 * Spese appena aggiunte: per un paio di secondi le loro righe entrano con
 * un'animazione (classe "riga-entra"), così si vede dove sono finite.
 */
const recenti = new Map<string, number>();
const DURATA = 2500;

export function segnaRecente(id: string) {
  recenti.set(id, Date.now());
}

export function eRecente(id: string): boolean {
  const quando = recenti.get(id);
  if (quando === undefined) return false;
  if (Date.now() - quando > DURATA) {
    recenti.delete(id);
    return false;
  }
  return true;
}
