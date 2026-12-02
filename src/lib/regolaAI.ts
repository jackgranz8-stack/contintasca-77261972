import { chiamaAI } from "./ai";
import { REGOLE, normalizza, regolaPerId, type RegolaDiLegge } from "./scadenzeDiLegge";

/**
 * SCADENZA DI LEGGE RICONOSCIUTA DALL'AI
 *
 * Ultimo tentativo, quando le parole della tabella non bastano ("tagliando
 * ministeriale Panda", "rinnovo documento"). All'AI vanno SOLO il nome della
 * scadenza e id e titoli delle voci della tabella: sceglie una voce o nessuna.
 * Le regole mostrate restano sempre quelle scritte nella tabella.
 *
 * Le risposte restano in memoria sul telefono (anche i "nessuna"), così lo
 * stesso nome non viene chiesto due volte.
 */

const CHIAVE = "regole-legge-ai";
const MAX_MEMORIA = 200;

function leggiMemoria(): Record<string, string> {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(CHIAVE) : null;
    const o: unknown = v ? JSON.parse(v) : {};
    return o && typeof o === "object" ? (o as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function salvaMemoria(chiave: string, id: string) {
  try {
    const m = leggiMemoria();
    delete m[chiave];
    m[chiave] = id;
    const voci = Object.entries(m).slice(-MAX_MEMORIA);
    localStorage.setItem(CHIAVE, JSON.stringify(Object.fromEntries(voci)));
  } catch {
    // Memoria non disponibile: si richiederà la prossima volta.
  }
}

/** Voce della tabella scelta dall'AI per un nome, o null. Non lancia mai errori. */
export async function regolaDaAI(nome: string): Promise<RegolaDiLegge | null> {
  const chiave = normalizza(nome).trim();
  if (chiave.length < 4) return null;
  const ricordata = leggiMemoria()[chiave];
  if (ricordata !== undefined) return ricordata ? regolaPerId(ricordata) : null;

  const esito = await chiamaAI("regola", {
    descrizione: nome.trim().slice(0, 80),
    regole: REGOLE.map((r) => ({ id: r.id, titolo: r.titolo })),
  });
  if (!esito.ok) return null;
  const id = (esito.dati as { regola?: unknown } | null)?.regola;
  const trovata = typeof id === "string" ? regolaPerId(id) : null;
  salvaMemoria(chiave, trovata?.id ?? "");
  return trovata;
}
