import { spostaGiorni, todayISO, uid } from "./format";
import {
  fromISO,
  giornoDopo,
  occorrenzeTra as occorrenzeRicorrente,
  prossimaOccorrenza,
  toISO,
} from "./ricorrenze";
import type { AppState, Recurring, Scadenza, Transaction } from "./types";

/*
 * SCADENZE: LA LOGICA
 *
 * Una scadenza (bollo, assicurazione, IMU...) è diversa da una spesa
 * ricorrente: non si registra da sola. Ha una "prossima data"; quando
 * l'utente la segna pagata nasce la spesa vera e la scadenza passa alla
 * volta successiva (se si ripete) oppure viene archiviata (se è una tantum).
 *
 * Qui stanno solo funzioni pure, senza React né database: sono le parti che
 * è facile sbagliare (mesi di lunghezza diversa, ripetizioni, raggruppamenti)
 * e così si verificano con i test in scadenze.test.ts.
 */

/** Le scadenze di uno stato (lo stato salvato prima di questa funzione non le ha). */
export const scadenzeDi = (s: AppState): Scadenza[] => s.scadenze ?? [];

/** Le scadenze ancora in corso (non archiviate). */
export const attive = (s: AppState): Scadenza[] => scadenzeDi(s).filter((x) => !x.archiviata);

/**
 * La data spostata di n mesi, tenendo lo stesso giorno quando esiste.
 * Il 31 gennaio + 1 mese diventa il 28 (o 29) febbraio, non il 3 marzo.
 */
export function aggiungiMesi(iso: string, mesi: number): string {
  const d = fromISO(iso);
  const giorno = d.getDate();
  const primo = new Date(d.getFullYear(), d.getMonth() + mesi, 1);
  const ultimo = new Date(primo.getFullYear(), primo.getMonth() + 1, 0).getDate();
  primo.setDate(Math.min(giorno, ultimo));
  return toISO(primo);
}

/**
 * Tutte le date in cui una scadenza cade fra "da" e "a" (comprese).
 * Una tantum: al massimo una. Ripetuta: la prossima data e le successive.
 * Le date prima della prossima non contano: sono già state pagate.
 */
export function dateTra(s: Scadenza, da: string, a: string): string[] {
  if (s.archiviata) return [];
  const out: string[] = [];
  let d = s.data;
  // Limite di sicurezza: con "ogni mese" su 10 anni sono 120 date.
  for (let i = 0; i < 600 && d <= a; i++) {
    if (d >= da) out.push(d);
    if (!s.ogniMesi) break;
    d = aggiungiMesi(d, s.ogniMesi);
  }
  return out;
}

/** Una singola occorrenza, per calendario e totali. */
export type Occorrenza = {
  scadenza: Scadenza;
  data: string;
  /** Vero se è la prossima data salvata: solo questa si può segnare pagata. */
  prossima: boolean;
};

export function occorrenzeTra(lista: Scadenza[], da: string, a: string): Occorrenza[] {
  return lista
    .flatMap((s) =>
      dateTra(s, da, a).map((data) => ({ scadenza: s, data, prossima: data === s.data })),
    )
    .sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : 0));
}

/** Scadenze con la data già passata e non ancora segnate pagate. */
export function scadute(lista: Scadenza[], oggi = todayISO()): Scadenza[] {
  return lista
    .filter((s) => !s.archiviata && s.data < oggi)
    .sort((a, b) => (a.data < b.data ? -1 : 1));
}

/** Quanto c'è da pagare nei prossimi N giorni (oggi compreso), ripetizioni incluse. */
export function totaleProssimiGiorni(lista: Scadenza[], giorni = 30, oggi = todayISO()) {
  const occ = occorrenzeTra(lista, oggi, spostaGiorni(oggi, giorni - 1));
  return { totale: occ.reduce((a, o) => a + o.scadenza.importo, 0), numero: occ.length };
}

/**
 * FONDO SCADENZE: quanto mettere da parte ogni mese per coprire tutte le
 * scadenze dei prossimi 12 mesi senza sorprese. È la loro somma divisa per
 * 12 (le scadute non contano: quelle vanno pagate e basta).
 */
export function fondoMensile(lista: Scadenza[], oggi = todayISO()): number {
  const a = spostaGiorni(aggiungiMesi(oggi, 12), -1);
  const totale = occorrenzeTra(lista, oggi, a).reduce((s, o) => s + o.scadenza.importo, 0);
  return Math.round((totale / 12) * 100) / 100;
}

export type GruppoScadenze = {
  chiave: "scadute" | "mese" | "tre-mesi" | "dopo";
  titolo: string;
  voci: Scadenza[];
};

/**
 * La lista divisa in gruppi, ognuno ordinato per data:
 * scadute, entro la fine del mese, entro 3 mesi, più avanti.
 * Ogni scadenza compare una volta sola, alla sua prossima data.
 * I gruppi vuoti non ci sono.
 */
export function raggruppa(lista: Scadenza[], oggi = todayISO()): GruppoScadenze[] {
  const fineMese = toISO(new Date(fromISO(oggi).getFullYear(), fromISO(oggi).getMonth() + 1, 0));
  const treMesi = aggiungiMesi(oggi, 3);
  const gruppi: GruppoScadenze[] = [
    { chiave: "scadute", titolo: "Scadute", voci: [] },
    { chiave: "mese", titolo: "Questo mese", voci: [] },
    { chiave: "tre-mesi", titolo: "Prossimi 3 mesi", voci: [] },
    { chiave: "dopo", titolo: "Più avanti", voci: [] },
  ];
  const ordinate = lista
    .filter((s) => !s.archiviata)
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.nome.localeCompare(b.nome)));
  for (const s of ordinate) {
    const g =
      s.data < oggi
        ? gruppi[0]
        : s.data <= fineMese
          ? gruppi[1]
          : s.data <= treMesi
            ? gruppi[2]
            : gruppi[3];
    g?.voci.push(s);
  }
  return gruppi.filter((g) => g.voci.length > 0);
}

/** Ripetizioni proposte: coprono bollo, assicurazioni, IMU, revisione, documenti. */
export const RIPETIZIONI: (number | null)[] = [null, 1, 2, 3, 4, 6, 12, 24, 36, 48, 60, 72, 120];
export const PREAVVISI = [0, 1, 3, 7, 14, 30, 60, 90];

/** "Il giorno stesso", "1 giorno prima", "7 giorni prima". */
export const etichettaPreavviso = (g: number) =>
  g === 0 ? "Il giorno stesso" : g === 1 ? "1 giorno prima" : `${g} giorni prima`;

/** "una tantum", "ogni mese", "ogni 3 mesi", "ogni anno", "ogni 2 anni"... */
export function etichettaRipetizione(ogniMesi: number | null): string {
  if (!ogniMesi) return "una tantum";
  if (ogniMesi === 1) return "ogni mese";
  if (ogniMesi === 12) return "ogni anno";
  if (ogniMesi % 12 === 0) return `ogni ${ogniMesi / 12} anni`;
  if (ogniMesi === 6) return "ogni 6 mesi";
  return `ogni ${ogniMesi} mesi`;
}

/** Giorni fra oggi e la data: negativo se è già passata. */
export function giorniA(data: string, oggi = todayISO()): number {
  return Math.round((fromISO(data).getTime() - fromISO(oggi).getTime()) / 86_400_000);
}

/** "oggi", "domani", "tra 12 giorni", "ieri", "scaduta da 5 giorni". */
export function etichettaDistanza(data: string, oggi = todayISO()): string {
  const g = giorniA(data, oggi);
  if (g === 0) return "oggi";
  if (g === 1) return "domani";
  if (g > 1) return `tra ${g} giorni`;
  if (g === -1) return "scaduta ieri";
  return `scaduta da ${-g} giorni`;
}

/**
 * SEGNA COME PAGATA
 * - aggiunge la spesa (importo e data confermati dall'utente, nota = nome
 *   della scadenza, collegata con scadenzaId);
 * - se la scadenza si ripete, la sposta alla volta successiva (partendo dalla
 *   data in cui scadeva, non da quella del pagamento: pagare il bollo con una
 *   settimana di ritardo non deve spostare quello dell'anno dopo);
 * - se è una tantum, la archivia.
 */
/** Dati del pagamento di una scadenza; segno 730 facoltativo. */
export type Pagamento = {
  importo: number;
  data: string;
  detrazione?: string | null;
  tracciabile?: boolean | null;
};

export function segnaPagata(
  state: AppState,
  id: string,
  pagamento: Pagamento,
  spesaId: string = uid(),
): AppState {
  const s = scadenzeDi(state).find((x) => x.id === id);
  if (!s) return state;
  const spesa: Transaction = {
    id: spesaId,
    importo: pagamento.importo,
    categoria: s.categoria,
    data: pagamento.data,
    nota: s.nome,
    ricorrenteId: null,
    scadenzaId: s.id,
    ...(pagamento.detrazione
      ? { detrazione: pagamento.detrazione, tracciabile: pagamento.tracciabile ?? true }
      : {}),
  };
  const aggiornata: Scadenza = s.ogniMesi
    ? { ...s, data: aggiungiMesi(s.data, s.ogniMesi) }
    : { ...s, archiviata: true };
  return {
    ...state,
    transazioni: [...state.transazioni, spesa],
    scadenze: scadenzeDi(state).map((x) => (x.id === id ? aggiornata : x)),
  };
}

/* ---------------------------------------------------------------------- */
/*  TUTTO CIÒ CHE ARRIVA: scadenze + spese ricorrenti + spese programmate  */
/* ---------------------------------------------------------------------- */

/*
 * La sezione Scadenze raccoglie in un posto solo le tre cose "in arrivo":
 * - SCADENZE: si segnano pagate a mano (vedi sopra);
 * - RICORRENTI: si registrano da sole alla data (lib/ricorrenze.ts). Qui
 *   contano solo le date future: quelle fino a oggi sono già spese vere;
 * - PROGRAMMATE: spese inserite a mano con una data futura.
 * Un "evento" è una singola data di una di queste tre.
 */
export type TipoEvento = "scadenza" | "ricorrente" | "programmata";

export type Evento = {
  /** Chiave unica per le liste React. */
  chiave: string;
  tipo: TipoEvento;
  data: string;
  nome: string;
  importo: number;
  categoria: string;
  /** Solo per le scadenze: vero se è la prossima data (quella che si paga). */
  prossima: boolean;
  scadenza?: Scadenza;
  ricorrente?: Recurring;
  transazione?: Transaction;
};

const perData = (a: Evento, b: Evento) =>
  a.data < b.data ? -1 : a.data > b.data ? 1 : a.nome.localeCompare(b.nome, "it");

const daScadenza = (s: Scadenza, data: string): Evento => ({
  chiave: `sc:${s.id}:${data}`,
  tipo: "scadenza",
  data,
  nome: s.nome,
  importo: s.importo,
  categoria: s.categoria,
  prossima: data === s.data,
  scadenza: s,
});

const daRicorrente = (r: Recurring, data: string): Evento => ({
  chiave: `ric:${r.id}:${data}`,
  tipo: "ricorrente",
  data,
  nome: r.nome,
  importo: r.importo,
  categoria: r.categoria,
  prossima: false,
  ricorrente: r,
});

const daProgrammata = (t: Transaction): Evento => ({
  chiave: `tx:${t.id}`,
  tipo: "programmata",
  data: t.data,
  nome: t.nota || "Spesa programmata",
  importo: t.importo,
  categoria: t.categoria,
  prossima: false,
  transazione: t,
});

/** Ricorrenti che contano: attive e con una categoria ancora esistente. */
const ricorrentiValide = (state: AppState) =>
  state.ricorrenti.filter((r) => r.attiva && state.categorie.some((c) => c.id === r.categoria));

/**
 * Tutti gli eventi fra "da" e "a" (compresi), ripetizioni incluse: per il
 * calendario e per i totali. Le ricorrenti partono da domani e saltano le
 * date già registrate come spesa.
 */
export function eventiTra(state: AppState, da: string, a: string, oggi = todayISO()): Evento[] {
  const out: Evento[] = occorrenzeTra(attive(state), da, a).map((o) =>
    daScadenza(o.scadenza, o.data),
  );
  const daRic = da > oggi ? da : giornoDopo(oggi);
  for (const r of ricorrentiValide(state)) {
    for (const data of occorrenzeRicorrente(r, daRic, a)) {
      const giaRegistrata = state.transazioni.some(
        (t) => t.ricorrenteId === r.id && t.data === data,
      );
      if (!giaRegistrata) out.push(daRicorrente(r, data));
    }
  }
  for (const t of state.transazioni) {
    if (t.data > oggi && t.data >= da && t.data <= a) out.push(daProgrammata(t));
  }
  return out.sort(perData);
}

/**
 * La prossima data futura (dopo oggi) di una ricorrente non ancora registrata
 * come spesa, entro un anno. null se non ce n'è (es. finita).
 */
export function prossimaDataRicorrente(state: AppState, r: Recurring, oggi = todayISO()) {
  let data = prossimaOccorrenza(r, oggi);
  for (let i = 0; data && i < 60; i++) {
    const d = data;
    if (!state.transazioni.some((t) => t.ricorrenteId === r.id && t.data === d)) break;
    data = prossimaOccorrenza(r, d);
  }
  return data;
}

/**
 * Per la LISTA.
 * - Le scadenze già scadute, alla loro data.
 * - Fino all'orizzonte (3 mesi): TUTTE le date, ripetizioni comprese. Così
 *   l'affitto compare a dicembre, gennaio e febbraio, non solo la prima volta.
 * - Oltre l'orizzonte: solo la prossima data di ciò che prima non compare
 *   (bollo annuale, assicurazione semestrale...), per non perderlo di vista.
 */
export function prossimiEventi(
  state: AppState,
  oggi = todayISO(),
  orizzonte = aggiungiMesi(oggi, 3),
): Evento[] {
  const out: Evento[] = scadute(attive(state), oggi).map((s) => daScadenza(s, s.data));
  const vicini = eventiTra(state, oggi, orizzonte, oggi);
  out.push(...vicini);
  const presenti = new Set(
    vicini.map((e) => e.scadenza?.id ?? e.ricorrente?.id ?? e.transazione?.id ?? ""),
  );
  for (const s of attive(state)) {
    if (s.data > orizzonte && !presenti.has(s.id)) out.push(daScadenza(s, s.data));
  }
  for (const r of ricorrentiValide(state)) {
    if (presenti.has(r.id)) continue;
    const data = prossimaDataRicorrente(state, r, oggi);
    if (data) out.push(daRicorrente(r, data));
  }
  for (const t of state.transazioni) {
    if (t.data > orizzonte) out.push(daProgrammata(t));
  }
  return out.sort(perData);
}

/** Totale e numero degli eventi dei prossimi N giorni (oggi compreso). */
export function totaleEventi(state: AppState, giorni = 30, oggi = todayISO()) {
  const ev = eventiTra(state, oggi, spostaGiorni(oggi, giorni - 1), oggi);
  return { totale: ev.reduce((a, e) => a + e.importo, 0), numero: ev.length };
}

export type GruppoEventi = {
  chiave: "scadute" | "mese" | "tre-mesi" | "dopo";
  titolo: string;
  voci: Evento[];
};

/** Come raggruppa(), ma per gli eventi di tutti e tre i tipi. */
export function raggruppaEventi(eventi: Evento[], oggi = todayISO()): GruppoEventi[] {
  const o = fromISO(oggi);
  const fineMese = toISO(new Date(o.getFullYear(), o.getMonth() + 1, 0));
  const treMesi = aggiungiMesi(oggi, 3);
  const gruppi: GruppoEventi[] = [
    { chiave: "scadute", titolo: "Scadute", voci: [] },
    { chiave: "mese", titolo: "Questo mese", voci: [] },
    { chiave: "tre-mesi", titolo: "Prossimi 3 mesi", voci: [] },
    { chiave: "dopo", titolo: "Più avanti", voci: [] },
  ];
  for (const e of [...eventi].sort(perData)) {
    const g =
      e.data < oggi
        ? gruppi[0]
        : e.data <= fineMese
          ? gruppi[1]
          : e.data <= treMesi
            ? gruppi[2]
            : gruppi[3];
    g?.voci.push(e);
  }
  return gruppi.filter((g) => g.voci.length > 0);
}
