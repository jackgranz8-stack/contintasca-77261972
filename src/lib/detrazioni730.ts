/**
 * SPESE DETRAIBILI NEL 730
 *
 * Tabella delle principali spese di una persona comune che danno una
 * detrazione IRPEF nel 730, con limiti, franchigie e obbligo di pagamento
 * tracciabile. Come per le scadenze di legge (scadenzeDiLegge.ts) le regole
 * stanno SOLO qui, verificate a mano: l'app le usa per proporre il segno "730"
 * e per stimare quanto si recupera, ma decide sempre la persona.
 *
 * Valori per le spese sostenute nel 2026 (dichiarazione 730/2027), uguali a
 * quelli del 730/2026. Il DDL di Bilancio 2027 riscrive le detrazioni nel
 * nuovo testo unico: da ricontrollare quando sarà legge.
 */
import type { Transaction } from "./types";

export const VERIFICATA_IL_730 = "2026-12-02";
export const DA_RICONTROLLARE_730 =
  "Legge di Bilancio 2027 (in Parlamento): può cambiare limiti e regole delle detrazioni.";

export const FRANCHIGIA = 129.11;
export const PERCENTUALE = 0.19;

export type VoceDetrazione = {
  id: string;
  titolo: string;
  /** Limite massimo di spesa su cui calcolare la detrazione (null = nessuno). */
  limite: number | null;
  /** A cosa si riferisce il limite. */
  limitePer?: "anno" | "persona" | "figlio" | "decesso";
  /** Parte non detraibile (solo spese sanitarie e veterinarie). */
  franchigia?: number;
  /**
   * "obbligatoria": senza carta, bancomat o bonifico non si detrae.
   * "eccezioni": obbligatoria, ma farmaci, dispositivi medici e strutture
   * pubbliche o convenzionate valgono anche in contanti.
   */
  tracciabilita: "obbligatoria" | "eccezioni";
  /** Parole (minuscole, senza accenti) che fanno proporre la voce. */
  parole: string[];
  escludi?: string[];
  /** Condizione da far presente quando la si propone. */
  condizione?: string;
  /** Rigo o codice del quadro E, quando verificato. */
  codice?: string;
  /** Esclusa dal tetto per i redditi oltre 75.000 €. */
  fuoriTetto?: boolean;
  note: string[];
  fonte: { nome: string; url?: string };
};

export const VOCI_730: VoceDetrazione[] = [
  {
    id: "sanitarie",
    titolo: "Spese sanitarie",
    limite: null,
    franchigia: FRANCHIGIA,
    tracciabilita: "eccezioni",
    codice: "rigo E1",
    fuoriTetto: true,
    parole: [
      "farmacia",
      "parafarmacia",
      "farmaci",
      "farmaco",
      "medicine",
      "medicinali",
      "visita",
      "visita medica",
      "medico",
      "dentista",
      "odontoiatra",
      "ortodonzia",
      "oculista",
      "occhiali",
      "lenti a contatto",
      "analisi",
      "esami del sangue",
      "ticket",
      "ecografia",
      "radiografia",
      "risonanza",
      "tac",
      "fisioterapia",
      "fisioterapista",
      "osteopata",
      "psicologo",
      "psicoterapia",
      "logopedista",
      "ortopedico",
      "dermatologo",
      "ginecologo",
      "cardiologo",
      "pediatra",
      "specialista",
      "apparecchio acustico",
      "plantari",
    ],
    escludi: ["veterinari", "cane", "gatto"],
    note: [
      "19% della parte che supera 129,11 € l'anno, senza limite massimo.",
      "Serve il pagamento tracciabile, tranne farmaci, dispositivi medici e prestazioni di strutture pubbliche o convenzionate.",
      "Di solito sono già nel 730 precompilato (Sistema Tessera Sanitaria): qui servono a controllare.",
    ],
    fonte: {
      nome: "Agenzia delle Entrate — guida alle spese sanitarie",
      url: "https://www1.agenziaentrate.gov.it/web_app_entrate/spese_sanitarie.html",
    },
  },
  {
    id: "veterinarie",
    titolo: "Spese veterinarie",
    limite: 550,
    limitePer: "anno",
    franchigia: FRANCHIGIA,
    tracciabilita: "obbligatoria",
    codice: "codice 29",
    parole: ["veterinario", "veterinaria", "veterinarie", "vet", "clinica veterinaria"],
    condizione: "Animali da compagnia o per pratica sportiva, detenuti legalmente.",
    note: [
      "19% della parte tra 129,11 € e 550 € l'anno: al massimo circa 80 €.",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "TUIR art. 15 c.1 lett. c-bis — Centro Fiscale, guida 2026",
      url: "https://centrofiscale.com/spese-veterinarie-detraibili-2026-limite-730/",
    },
  },
  {
    id: "scuola",
    titolo: "Spese scolastiche",
    limite: 1000,
    limitePer: "figlio",
    tracciabilita: "obbligatoria",
    codice: "codice 12",
    parole: [
      "scuola",
      "retta scolastica",
      "mensa",
      "mensa scolastica",
      "gita scolastica",
      "contributo scolastico",
      "tassa scolastica",
      "assicurazione scolastica",
      "scuola materna",
      "scuola dell infanzia",
      "asilo",
      "doposcuola",
      "pre scuola",
    ],
    escludi: ["libri", "libro", "zaino", "cancelleria", "nido", "guida", "universit", "aziendale"],
    condizione: "Dall'infanzia alle superiori: rette, mensa, gite e attività della scuola.",
    note: [
      "19% fino a 1.000 € l'anno per ogni studente.",
      "Libri di testo, zaini e cancelleria non sono detraibili.",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "TUIR art. 15 c.1 lett. e-bis, modificato da L. 207/2024 — Eutekne",
      url: "https://www.ecnews.it/fiscale/in-pratica/guida-agli-adempimenti/la-detrazione-delle-spese-per-la-frequenza-scolastica/",
    },
  },
  {
    id: "universita",
    titolo: "Spese universitarie",
    limite: null,
    tracciabilita: "obbligatoria",
    codice: "codice 13",
    parole: ["universita", "tasse universitarie", "iscrizione universita", "ateneo", "master"],
    note: [
      "Università statali: 19% di tutta la spesa per tasse e contributi.",
      "Università non statali: entro i limiti fissati ogni anno dal Ministero.",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "CAF Informa — detrazioni 730/2026",
      url: "https://cafinforma.it/detrazioni-730-2026-spese-detraibili/",
    },
  },
  {
    id: "asilo-nido",
    titolo: "Asilo nido",
    limite: 632,
    limitePer: "figlio",
    tracciabilita: "obbligatoria",
    codice: "codice 33",
    parole: ["asilo nido", "nido", "retta nido", "sezione primavera"],
    note: [
      "19% fino a 632 € l'anno per ogni figlio.",
      "Non spetta se per la stessa spesa si riceve il bonus nido INPS.",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "Leggi Oggi — 730/2026 e detrazioni per i figli",
      url: "https://www.leggioggi.it/modello-730-2026-spese-per-i-figli-detraibili/",
    },
  },
  {
    id: "sport-ragazzi",
    titolo: "Sport dei ragazzi (5–18 anni)",
    limite: 210,
    limitePer: "figlio",
    tracciabilita: "obbligatoria",
    codice: "codice 16",
    parole: [
      "palestra",
      "piscina",
      "nuoto",
      "calcio",
      "danza",
      "pallavolo",
      "basket",
      "tennis",
      "judo",
      "karate",
      "ginnastica",
      "iscrizione sportiva",
      "corso di nuoto",
    ],
    condizione: "Solo per ragazzi tra 5 e 18 anni: iscrizione e abbonamento.",
    note: ["19% fino a 210 € l'anno per ogni ragazzo.", "Serve il pagamento tracciabile."],
    fonte: {
      nome: "Leggi Oggi — 730/2026 e detrazioni per i figli",
      url: "https://www.leggioggi.it/modello-730-2026-spese-per-i-figli-detraibili/",
    },
  },
  {
    id: "trasporto-pubblico",
    titolo: "Abbonamento ai mezzi pubblici",
    limite: 250,
    limitePer: "persona",
    tracciabilita: "obbligatoria",
    parole: [
      "abbonamento bus",
      "abbonamento autobus",
      "abbonamento treno",
      "abbonamento tram",
      "abbonamento metro",
      "abbonamento mezzi",
      "abbonamento trasporti",
      "abbonamento trenitalia",
      "abbonamento atm",
      "abbonamento atac",
      "abbonamento actv",
      "abbonamento mom",
    ],
    condizione: "Abbonamenti locali, regionali e interregionali, non i biglietti singoli.",
    note: [
      "19% fino a 250 € l'anno, anche per i familiari a carico.",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "Investire Oggi — detrazioni 730",
      url: "https://www.investireoggi.it/?p=120826",
    },
  },
  {
    id: "mutuo",
    titolo: "Interessi del mutuo prima casa",
    limite: 4000,
    limitePer: "anno",
    tracciabilita: "obbligatoria",
    fuoriTetto: true,
    parole: ["mutuo", "interessi mutuo", "rata mutuo"],
    condizione: "Solo la quota interessi del mutuo per l'abitazione principale.",
    note: [
      "19% degli interessi pagati, fino a 4.000 € l'anno.",
      "Della rata conta solo la parte di interessi: il dato giusto è nella certificazione della banca.",
      "Per i redditi oltre 75.000 € sono fuori dal tetto solo i mutui stipulati entro il 2024.",
    ],
    fonte: {
      nome: "Investire Oggi — detrazioni 730",
      url: "https://www.investireoggi.it/?p=120826",
    },
  },
  {
    id: "assicurazioni",
    titolo: "Assicurazione vita o infortuni",
    limite: 530,
    limitePer: "anno",
    tracciabilita: "obbligatoria",
    parole: [
      "assicurazione vita",
      "polizza vita",
      "assicurazione infortuni",
      "polizza infortuni",
      "non autosufficienza",
    ],
    note: [
      "19% fino a 530 € l'anno per vita e infortuni (limite più alto per il rischio di non autosufficienza).",
      "Serve il pagamento tracciabile.",
    ],
    fonte: {
      nome: "CAF CISL — elenco detrazioni",
      url: "https://www.firstcisl.it/calabria/wp-content/uploads/sites/48/2020/05/caf_cisl_lo_sai_che_lo_detrai_2020.pdf",
    },
  },
  {
    id: "funebri",
    titolo: "Spese funebri",
    limite: 1550,
    limitePer: "decesso",
    tracciabilita: "obbligatoria",
    codice: "codice 14",
    parole: ["funerale", "funebri", "onoranze funebri"],
    note: ["19% fino a 1.550 € per ogni decesso.", "Serve il pagamento tracciabile."],
    fonte: {
      nome: "Centro Fiscale — spese detraibili 730/2026",
      url: "https://centrofiscale.com/detrazioni-730-2026-spese-detraibili/",
    },
  },
  {
    id: "affitto-studenti",
    titolo: "Affitto per studenti fuori sede",
    limite: 2633,
    limitePer: "anno",
    tracciabilita: "obbligatoria",
    parole: ["affitto studente", "affitto universitario", "alloggio universitario", "fuori sede"],
    condizione: "Studenti universitari iscritti lontano dal comune di residenza.",
    note: ["19% fino a 2.633 € l'anno.", "Serve il pagamento tracciabile."],
    fonte: {
      nome: "Cose di Casa — detrazioni per i figli",
      url: "https://www.cosedicasa.com/normativa-legge/scuola-sport-asilo-le-detrazioni-per-i-figli-previste-dalla-denuncia-dei-redditi-71063",
    },
  },
];

export const NOTA_TETTO_75K =
  "Con reddito complessivo oltre 75.000 € le detrazioni (escluse le sanitarie) hanno un tetto: 14.000 € fino a 100.000 € di reddito e 8.000 € oltre, ridotti in base ai figli a carico.";

export const voce730 = (id: string | null | undefined) =>
  (id && VOCI_730.find((v) => v.id === id)) || null;

// ---------------------------------------------------------------- proposta

function normalizza(t: string): string {
  return ` ${t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/**
 * La voce del 730 da proporre per una descrizione (e, in seconda battuta, per
 * il nome della categoria), o null. Vince la parola più lunga trovata.
 */
export function proponi730(descrizione: string, nomeCategoria = ""): VoceDetrazione | null {
  const cerca = (testo: string) => {
    let migliore: { v: VoceDetrazione; l: number } | null = null;
    for (const v of VOCI_730) {
      if (v.escludi?.some((e) => testo.includes(e))) continue;
      for (const p of v.parole) {
        if (testo.includes(` ${p} `) && (!migliore || p.length > migliore.l))
          migliore = { v, l: p.length };
      }
    }
    return migliore?.v ?? null;
  };
  const d = normalizza(descrizione);
  if (d.trim().length >= 3) {
    const trovata = cerca(d);
    if (trovata) return trovata;
  }
  // Solo la categoria "salute/medico/farmacia" basta a proporre le sanitarie.
  const c = normalizza(nomeCategoria);
  if (/ (salute|medic|farmac|sanit)/.test(c)) return voce730("sanitarie");
  return null;
}

// ---------------------------------------------------------------- riepilogo

export type RigaRiepilogo = {
  voce: VoceDetrazione;
  spese: Transaction[];
  totale: number;
  /** Spese pagate in contanti dove la tracciabilità è obbligatoria. */
  nonValide: number;
  /** Spese sanitarie in contanti: valgono solo se farmaci, dispositivi o SSN. */
  daVerificare: number;
  /** Importo su cui si calcola la detrazione (dopo limite e franchigia). */
  base: number;
  detrazione: number;
};

const arrotonda = (n: number) => Math.round(n * 100) / 100;

/** Spese con il segno 730 di un anno, raggruppate per voce, con la stima. */
export function riepilogo730(transazioni: Transaction[], anno: number): RigaRiepilogo[] {
  const righe: RigaRiepilogo[] = [];
  for (const voce of VOCI_730) {
    const spese = transazioni
      .filter((t) => t.detrazione === voce.id && t.data.startsWith(`${anno}-`))
      .sort((a, b) => (a.data < b.data ? 1 : -1));
    if (spese.length === 0) continue;
    const totale = spese.reduce((s, t) => s + t.importo, 0);
    const contanti = spese
      .filter((t) => t.tracciabile === false)
      .reduce((s, t) => s + t.importo, 0);
    const nonValide = voce.tracciabilita === "obbligatoria" ? contanti : 0;
    const daVerificare = voce.tracciabilita === "eccezioni" ? contanti : 0;
    const valide = totale - nonValide;
    const conLimite = voce.limite === null ? valide : Math.min(valide, voce.limite);
    const base = Math.max(0, conLimite - (voce.franchigia ?? 0));
    righe.push({
      voce,
      spese,
      totale: arrotonda(totale),
      nonValide: arrotonda(nonValide),
      daVerificare: arrotonda(daVerificare),
      base: arrotonda(base),
      detrazione: arrotonda(base * PERCENTUALE),
    });
  }
  return righe;
}
