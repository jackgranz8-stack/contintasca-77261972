import { todayISO } from "./format";
import { fromISO } from "./ricorrenze";
import { prossimaDataRicorrente } from "./scadenze";
import type { AppState, Recurring, Scadenza, Transaction } from "./types";

/*
 * TRASFORMARE UNA SPESA DA UN TIPO ALL'ALTRO
 *
 * Le quattro forme di una spesa nell'app:
 * - SPESA: una transazione con data di oggi o passata;
 * - PROGRAMMATA: una transazione con data futura (diventa "spesa" da sola
 *   quando arriva il giorno);
 * - RICORRENTE: una regola che registra la spesa da sola a ogni scadenza;
 * - SCADENZA: una data (anche ripetuta) che l'utente segna pagata a mano.
 *
 * Spesa e programmata sono la stessa cosa con una data diversa: si passa
 * dall'una all'altra cambiando la data. Qui stanno i passaggi veri, quelli
 * che cambiano il tipo di oggetto. Tutte funzioni pure: l'id del nuovo
 * oggetto e la data di oggi arrivano da fuori, così i test sono ripetibili.
 */

export type Rif =
  | { tipo: "transazione"; id: string }
  | { tipo: "ricorrente"; id: string }
  | { tipo: "scadenza"; id: string };

export type Destinazione = "scadenza" | "ricorrente" | "programmata";

/** Le trasformazioni possibili da ogni tipo. */
export function destinazioniPossibili(da: Rif["tipo"], s?: Scadenza): Destinazione[] {
  if (da === "transazione") return ["scadenza", "ricorrente"];
  if (da === "ricorrente") return ["scadenza", "programmata"];
  // Una scadenza una tantum non ha una cadenza da dare alla ricorrente.
  return s && !s.ogniMesi ? ["programmata"] : ["ricorrente", "programmata"];
}

const giornoDelMese = (iso: string) => Math.min(28, Math.max(1, fromISO(iso).getDate()));

function nomeDi(state: AppState, nota: string, categoria: string) {
  return nota.trim() || state.categorie.find((c) => c.id === categoria)?.nome || "Spesa";
}

/**
 * Esegue la trasformazione. Restituisce il nuovo stato e il riferimento
 * all'oggetto creato, oppure null se l'origine non esiste o il passaggio non
 * è previsto.
 */
export function trasforma(
  state: AppState,
  da: Rif,
  verso: Destinazione,
  nuovoId: string,
  oggi = todayISO(),
): { state: AppState; nuovo: Rif } | null {
  const scadenze = state.scadenze ?? [];

  /* ---------- da SPESA / PROGRAMMATA ---------- */
  if (da.tipo === "transazione") {
    const t = state.transazioni.find((x) => x.id === da.id);
    if (!t) return null;
    const senza = state.transazioni.filter((x) => x.id !== t.id);

    if (verso === "scadenza") {
      const s: Scadenza = {
        id: nuovoId,
        nome: nomeDi(state, t.nota, t.categoria),
        categoria: t.categoria,
        importo: t.importo,
        data: t.data,
        ogniMesi: null,
        preavviso: 7,
        nota: "",
        archiviata: false,
      };
      return {
        state: { ...state, transazioni: senza, scadenze: [...scadenze, s] },
        nuovo: { tipo: "scadenza", id: nuovoId },
      };
    }

    if (verso === "ricorrente") {
      const futura = t.data > oggi;
      const r: Recurring = {
        id: nuovoId,
        nome: nomeDi(state, t.nota, t.categoria),
        categoria: t.categoria,
        importo: t.importo,
        giorno: giornoDelMese(t.data),
        attiva: true,
        cadenza: "mesi",
        intervallo: 1,
        inizio: t.data,
        fine: null,
        // Spesa già fatta: resta nello storico come prima occorrenza, e la
        // ricorrente riparte da domani (niente spese "recuperate" a ritroso).
        ...(futura ? {} : { ultimaData: oggi }),
      };
      // Programmata: sparisce e la registrerà la ricorrente alla sua data.
      // Spesa già fatta: resta, collegata alla nuova ricorrente.
      const transazioni = futura
        ? senza
        : state.transazioni.map((x) => (x.id === t.id ? { ...x, ricorrenteId: nuovoId } : x));
      return {
        state: { ...state, transazioni, ricorrenti: [...state.ricorrenti, r] },
        nuovo: { tipo: "ricorrente", id: nuovoId },
      };
    }
    return null;
  }

  /* ---------- da RICORRENTE ---------- */
  if (da.tipo === "ricorrente") {
    const r = state.ricorrenti.find((x) => x.id === da.id);
    if (!r) return null;
    // La prossima volta in cui sarebbe stata registrata (o oggi, se non ce n'è).
    const data = prossimaDataRicorrente(state, r, oggi) ?? oggi;
    const ricorrenti = state.ricorrenti.filter((x) => x.id !== r.id);

    if (verso === "scadenza") {
      const s: Scadenza = {
        id: nuovoId,
        nome: r.nome,
        categoria: r.categoria,
        importo: r.importo,
        data,
        // Le cadenze settimanali non esistono per le scadenze: diventa una
        // tantum e la ripetizione si sistema a mano.
        ogniMesi: r.cadenza === "mesi" ? Math.max(1, r.intervallo) : null,
        preavviso: 3,
        nota: "",
        archiviata: false,
      };
      return {
        state: { ...state, ricorrenti, scadenze: [...scadenze, s] },
        nuovo: { tipo: "scadenza", id: nuovoId },
      };
    }

    if (verso === "programmata") {
      const t: Transaction = {
        id: nuovoId,
        importo: r.importo,
        categoria: r.categoria,
        data,
        nota: r.nome,
      };
      return {
        state: { ...state, ricorrenti, transazioni: [...state.transazioni, t] },
        nuovo: { tipo: "transazione", id: nuovoId },
      };
    }
    return null;
  }

  /* ---------- da SCADENZA ---------- */
  const s = scadenze.find((x) => x.id === da.id);
  if (!s) return null;
  const senzaScadenza = scadenze.filter((x) => x.id !== s.id);

  if (verso === "ricorrente") {
    if (!s.ogniMesi) return null;
    const r: Recurring = {
      id: nuovoId,
      nome: s.nome,
      categoria: s.categoria,
      importo: s.importo,
      giorno: giornoDelMese(s.data),
      attiva: true,
      cadenza: "mesi",
      intervallo: s.ogniMesi,
      inizio: s.data,
      fine: null,
    };
    return {
      state: { ...state, scadenze: senzaScadenza, ricorrenti: [...state.ricorrenti, r] },
      nuovo: { tipo: "ricorrente", id: nuovoId },
    };
  }

  if (verso === "programmata") {
    // Solo la prossima volta: una spesa programmata non si ripete.
    const t: Transaction = {
      id: nuovoId,
      importo: s.importo,
      categoria: s.categoria,
      data: s.data,
      nota: s.nome,
    };
    return {
      state: { ...state, scadenze: senzaScadenza, transazioni: [...state.transazioni, t] },
      nuovo: { tipo: "transazione", id: nuovoId },
    };
  }
  return null;
}
