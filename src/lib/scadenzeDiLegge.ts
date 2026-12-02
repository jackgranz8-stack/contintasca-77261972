/**
 * SCADENZE DI LEGGE
 *
 * Tabella delle scadenze che per legge hanno una periodicità fissa (bollo,
 * revisione, patente, documenti, IMU, 730...). Quando il nome di una scadenza
 * corrisponde a una voce, l'app propone periodicità, preavviso e data, e mostra
 * la regola con la sua fonte.
 *
 * REGOLA DI FONDO: le regole stanno SOLO qui, scritte e verificate a mano sulle
 * fonti. L'AI non scrive regole: al massimo sceglie quale voce di questa tabella
 * corrisponde a una descrizione strana ("tagliando ministeriale" → revisione),
 * e riceve solo id e titoli di queste voci (vedi regolaDaAI).
 *
 * REVISIONE DELLA TABELLA
 * - VERIFICATA_IL: data dell'ultima verifica completa sulle fonti.
 * - PROSSIMA_REVISIONE: entro quando ricontrollarla (dopo la Legge di bilancio).
 * - Ogni voce ha `daRicontrollare` se c'è una novità in arrivo da seguire.
 * Un'attività programmata ricorda la revisione a gennaio, maggio e settembre.
 */

export const VERIFICATA_IL = "2026-12-02";
export const PROSSIMA_REVISIONE = "2027-01-15";

/** Fascia d'età che cambia la durata di un documento. */
export type Fascia = { etichetta: string; ogniMesi: number | null; nota?: string };

export type Calcolo =
  /** Data dell'ultima revisione (o dell'immatricolazione): scade a fine mese. */
  | { tipo: "revisione" }
  /** Mese di scadenza del bollo: si paga entro la fine del mese dopo. */
  | { tipo: "bollo" }
  /** La durata dipende dall'età; la data è scritta sul documento. */
  | { tipo: "eta"; fasce: Fascia[] }
  /** Date fisse dell'anno, come "MM-GG". */
  | { tipo: "date"; date: string[] };

export type RegolaDiLegge = {
  id: string;
  titolo: string;
  /** Parole (già senza accenti e minuscole) che fanno riconoscere la voce. */
  parole: string[];
  /** Se il nome contiene una di queste, la voce non vale (es. "marca da bollo"). */
  escludi?: string[];
  /** Ogni quanti mesi si ripete (null = una tantum o dipende dall'età). */
  ogniMesi: number | null;
  /** Giorni di preavviso consigliati. */
  preavviso: number;
  /** La regola in una o due frasi, mostrata così com'è. */
  regola: string;
  /** Dettagli in più (eccezioni, casi particolari). */
  dettagli?: string[];
  /** Importo fisso per legge, se c'è. */
  importo?: number;
  calcolo?: Calcolo;
  fonte: { nome: string; url?: string };
  /** Novità annunciate da seguire alla prossima revisione. */
  daRicontrollare?: string;
};

export const REGOLE: RegolaDiLegge[] = [
  {
    id: "revisione-veicolo",
    titolo: "Revisione auto o moto",
    parole: ["revisione", "collaudo", "revisione auto", "revisione moto", "tagliando ministeriale"],
    escludi: ["caldaia", "caldaie", "bombol", "impianto"],
    ogniMesi: 24,
    preavviso: 30,
    regola:
      "La prima entro 4 anni dalla prima immatricolazione, poi ogni 2 anni. Va fatta entro la fine del mese di scadenza: dopo non c'è tolleranza.",
    dettagli: [
      "Vale per auto, moto e ciclomotori fino a 3,5 t.",
      "Taxi, NCC, ambulanze e mezzi oltre 3,5 t: ogni anno.",
    ],
    calcolo: { tipo: "revisione" },
    fonte: {
      nome: "Codice della strada, art. 80 — Ministero delle Infrastrutture e dei Trasporti",
      url: "https://www.mit.gov.it/revisione-periodica-veicoli",
    },
  },
  {
    id: "bollo-auto",
    titolo: "Bollo auto o moto",
    parole: ["bollo", "bollo auto", "bollo moto", "tassa automobilistica", "tassa di possesso"],
    escludi: ["marca", "caldaia", "blu", "bollino"],
    ogniMesi: 12,
    preavviso: 14,
    regola:
      "Si paga ogni anno, entro l'ultimo giorno del mese successivo a quello di scadenza (es. scadenza aprile → entro il 31 maggio). Il mese di scadenza è sulla ricevuta dell'ultimo pagamento.",
    dettagli: [
      "L'importo dipende da kW, classe Euro e regione: si calcola sul sito della regione o dell'ACI.",
      "Se l'ultimo giorno è sabato o festivo, slitta al primo giorno lavorativo.",
      "Dal 12 agosto 2026 è dovuto alla regione di residenza del proprietario.",
    ],
    calcolo: { tipo: "bollo" },
    fonte: {
      nome: "D.Lgs. 7 agosto 2026 n. 147 (tributi regionali) — ACI",
      url: "https://www.lautomobile.aci.it/?p=48186",
    },
    daRicontrollare:
      "Dal 1° gennaio 2028 il primo bollo delle auto nuove vale 12 mesi dal mese di immatricolazione: aggiornare la regola.",
  },
  {
    id: "rc-auto",
    titolo: "Assicurazione RC auto o moto",
    parole: [
      "rc auto",
      "rca",
      "rc moto",
      "assicurazione auto",
      "assicurazione moto",
      "polizza auto",
      "polizza moto",
      "assicurazione macchina",
    ],
    ogniMesi: 12,
    preavviso: 30,
    regola:
      "Di solito dura un anno e non si rinnova da sola: il tacito rinnovo è vietato dal 2013. Dopo la scadenza la RC resta valida per 15 giorni.",
    dettagli: [
      "I 15 giorni valgono solo per la RC annuale, non per furto, incendio o kasko.",
      "La data di scadenza è sul contratto.",
    ],
    fonte: { nome: "Codice civile, art. 1901; D.L. 179/2012 (abolizione del tacito rinnovo)" },
  },
  {
    id: "patente",
    titolo: "Rinnovo patente A o B",
    parole: ["patente", "rinnovo patente", "visita patente"],
    escludi: ["nautica"],
    ogniMesi: 120,
    preavviso: 60,
    regola:
      "Ogni 10 anni fino a 50 anni, ogni 5 fino a 70, ogni 3 fino a 80, poi ogni 2. Scade il giorno del compleanno: la data è scritta sulla patente.",
    calcolo: {
      tipo: "eta",
      fasce: [
        { etichetta: "Meno di 50 anni", ogniMesi: 120 },
        { etichetta: "50–69 anni", ogniMesi: 60 },
        { etichetta: "70–79 anni", ogniMesi: 36 },
        { etichetta: "80 anni o più", ogniMesi: 24 },
      ],
    },
    fonte: {
      nome: "Ministero delle Infrastrutture e dei Trasporti — Rinnovo patente",
      url: "https://www.mit.gov.it/rinnovo-patente",
    },
    daRicontrollare:
      "Il nuovo Codice della strada (schema approvato il 13/10/2026, in Parlamento) porterebbe i 10 anni fino a 65: non ancora in vigore.",
  },
  {
    id: "carta-identita",
    titolo: "Carta d'identità",
    parole: [
      "carta d identita",
      "carta identita",
      "cie",
      "documento d identita",
      "documento identita",
    ],
    ogniMesi: 120,
    preavviso: 90,
    regola:
      "Maggiorenni 10 anni, tra 3 e 18 anni 5 anni, sotto i 3 anni 3 anni. Scade al compleanno; si può rinnovare da 180 giorni prima.",
    dettagli: ["Rilasciata dal 30 luglio 2026 a chi ha almeno 70 anni: validità illimitata."],
    calcolo: {
      tipo: "eta",
      fasce: [
        { etichetta: "Maggiorenne", ogniMesi: 120 },
        { etichetta: "3–17 anni", ogniMesi: 60 },
        { etichetta: "Meno di 3 anni", ogniMesi: 36 },
        {
          etichetta: "70+ (fatta dal 30/7/2026)",
          ogniMesi: null,
          nota: "Validità illimitata: non serve una scadenza.",
        },
      ],
    },
    fonte: {
      nome: "Ministero dell'Interno, circolare DAIT 24/7/2026; D.L. 19/2026 art. 6",
      url: "https://amblondra.esteri.it/wp-content/uploads/2026/07/12044292circ-dait-060-servdemo-24-07-2026.pdf",
    },
  },
  {
    id: "passaporto",
    titolo: "Passaporto",
    parole: ["passaporto"],
    ogniMesi: 120,
    preavviso: 90,
    regola:
      "Maggiorenni 10 anni, tra 3 e 18 anni 5 anni, sotto i 3 anni 3 anni. Alla scadenza se ne chiede uno nuovo: prenota per tempo in Questura.",
    calcolo: {
      tipo: "eta",
      fasce: [
        { etichetta: "Maggiorenne", ogniMesi: 120 },
        { etichetta: "3–17 anni", ogniMesi: 60 },
        { etichetta: "Meno di 3 anni", ogniMesi: 36 },
      ],
    },
    fonte: {
      nome: "Polizia di Stato — modulo passaporto maggiorenni",
      url: "https://www.poliziadistato.it/statics/35/modello_308_maggiorenni_sito_polizia.pdf",
    },
  },
  {
    id: "imu",
    titolo: "IMU",
    parole: ["imu", "imposta municipale"],
    ogniMesi: 6,
    preavviso: 14,
    regola:
      "Acconto entro il 16 giugno, saldo entro il 16 dicembre (o tutto il 16 giugno). La prima casa è esente, tranne le categorie di lusso A/1, A/8, A/9.",
    dettagli: ["Se il 16 è sabato o festivo, slitta al primo giorno lavorativo."],
    calcolo: { tipo: "date", date: ["06-16", "12-16"] },
    fonte: {
      nome: "Il Sole 24 Ore NT+ Fisco — scadenze IMU 2026",
      url: "https://ntplusfisco.ilsole24ore.com/art/acconto-imu-novita-anche-immobili-inagibili-e-colpiti-eventi-naturali-AI68jnJD",
    },
  },
  {
    id: "730",
    titolo: "Dichiarazione dei redditi (730)",
    parole: ["730", "dichiarazione dei redditi", "dichiarazione redditi", "precompilata"],
    ogniMesi: 12,
    preavviso: 30,
    regola:
      "Il 730 precompilato è online dal 30 aprile; si può inviare dal 14 maggio fino al 30 settembre (date 2026).",
    dettagli: ["Chi presenta il modello Redditi ha tempo fino al 31 ottobre."],
    calcolo: { tipo: "date", date: ["09-30"] },
    fonte: {
      nome: "Agenzia delle Entrate, provvedimento 128479/2026 (calendario 730/2026)",
      url: "https://www.agi.it/economia/news/2026-04-30/730-online-precompilato-settembre-36837874/",
    },
    daRicontrollare: "Le date del 730/2027 escono a fine aprile 2027.",
  },
  {
    id: "canone-rai",
    titolo: "Canone RAI",
    parole: ["canone rai", "canone tv", "abbonamento rai", "canone televisivo"],
    ogniMesi: 12,
    preavviso: 14,
    importo: 90,
    regola:
      "90 € l'anno (2026). Con la luce intestata è già nella bolletta, in 10 rate da gennaio a ottobre: non serve pagarlo a parte. Senza contratto luce si paga con F24 entro il 31 gennaio.",
    dettagli: [
      "Chi non ha la TV deve presentare la dichiarazione entro il 31 gennaio di ogni anno.",
    ],
    calcolo: { tipo: "date", date: ["01-31"] },
    fonte: {
      nome: "PMI.it — Canone RAI 2026: importi ed esenzioni",
      url: "https://www.pmi.it/impresa/normativa/423474/canone-rai-2026-importi-esenzioni.html",
    },
    daRicontrollare: "Importo del 2027 nella Legge di bilancio.",
  },
  {
    id: "caldaia",
    titolo: "Controllo caldaia (bollino)",
    parole: [
      "caldaia",
      "bollino caldaia",
      "bollino blu",
      "prova fumi",
      "controllo fumi",
      "manutenzione caldaia",
      "revisione caldaia",
    ],
    ogniMesi: 48,
    preavviso: 30,
    regola:
      "Controllo di efficienza (prova fumi con bollino): caldaie a gas o GPL tra 10 e 100 kW ogni 4 anni; a gasolio, pellet o legna ogni 2 anni.",
    dettagli: [
      "La manutenzione ordinaria va fatta con la frequenza scritta dall'installatore nel libretto (spesso ogni anno).",
      "Regioni e comuni possono avere regole più strette: controlla il libretto d'impianto.",
    ],
    fonte: {
      nome: "D.P.R. 74/2013 — Regione del Veneto, conduzione impianti",
      url: "https://www.regione.veneto.it/web/energia/regole-conduzione-impianti",
    },
  },
  {
    id: "tessera-sanitaria",
    titolo: "Tessera sanitaria",
    parole: ["tessera sanitaria"],
    ogniMesi: 72,
    preavviso: 30,
    regola:
      "Vale 6 anni. Quella nuova arriva a casa da sola prima della scadenza: serve fare qualcosa solo se non arriva.",
    fonte: {
      nome: "Agenzia delle Entrate — Guida alla tessera sanitaria",
      url: "https://agenziaentrate.gov.it/portale/documents/20143/3200356/Guida-Tessera_Sanitaria.pdf",
    },
  },
  {
    id: "isee",
    titolo: "ISEE",
    parole: ["isee", "dsu"],
    ogniMesi: 12,
    preavviso: 14,
    regola:
      "L'ISEE scade sempre il 31 dicembre, qualunque sia la data in cui è stato fatto. La nuova DSU si presenta dal 1° gennaio (serve per assegno unico e bonus).",
    calcolo: { tipo: "date", date: ["12-31"] },
    fonte: {
      nome: "Ministero del Lavoro — ISEE",
      url: "https://www.lavoro.gov.it/strumenti-e-servizi/ISEE/Pagine/default.aspx",
    },
  },
];

// ---------------------------------------------------------------- riconoscimento

/** Testo confrontabile: minuscolo, senza accenti, solo lettere/numeri e spazi. */
export function normalizza(t: string): string {
  return ` ${t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/**
 * La voce che corrisponde al nome della scadenza, o null. Vince la parola più
 * lunga trovata (così "revisione caldaia" è la caldaia, non la revisione auto).
 */
export function regolaPerNome(nome: string): RegolaDiLegge | null {
  const testo = normalizza(nome);
  if (testo.trim().length < 3) return null;
  let migliore: { r: RegolaDiLegge; lunghezza: number } | null = null;
  for (const r of REGOLE) {
    if (r.escludi?.some((e) => testo.includes(e))) continue;
    for (const p of r.parole) {
      if (testo.includes(` ${p} `) && (!migliore || p.length > migliore.lunghezza)) {
        migliore = { r, lunghezza: p.length };
      }
    }
  }
  return migliore?.r ?? null;
}

export const regolaPerId = (id: string) => REGOLE.find((r) => r.id === id) ?? null;

// ---------------------------------------------------------------- calcoli

const pad = (n: number) => String(n).padStart(2, "0");
const ultimoGiorno = (anno: number, mese1: number) =>
  `${anno}-${pad(mese1)}-${pad(new Date(anno, mese1, 0).getDate())}`;

/**
 * Revisione: dall'ultima (o dall'immatricolazione, se mai fatta) alla fine del
 * mese di scadenza. `mese` è "AAAA-MM".
 */
export function scadenzaRevisione(mese: string, maiFatta: boolean): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(mese);
  if (!m) return null;
  const totale = Number(m[1]) * 12 + Number(m[2]) - 1 + (maiFatta ? 48 : 24);
  return ultimoGiorno(Math.floor(totale / 12), (totale % 12) + 1);
}

/**
 * Bollo: dal mese di scadenza (1-12) al prossimo termine di pagamento, cioè
 * la fine del mese dopo, a partire da oggi.
 */
export function scadenzaBollo(meseScadenza: number, oggi: string): string {
  const anno = Number(oggi.slice(0, 4));
  for (const a of [anno - 1, anno, anno + 1]) {
    const totale = a * 12 + meseScadenza; // mese dopo, base 0
    const d = ultimoGiorno(Math.floor(totale / 12), (totale % 12) + 1);
    if (d >= oggi) return d;
  }
  return ultimoGiorno(anno + 1, meseScadenza);
}

/** Prossima fra le date fisse dell'anno ("MM-GG"), da oggi compreso. */
export function prossimaDataFissa(date: string[], oggi: string): string {
  const anno = Number(oggi.slice(0, 4));
  const tutte = [anno, anno + 1].flatMap((a) => date.map((d) => `${a}-${d}`)).sort();
  return tutte.find((d) => d >= oggi) ?? tutte[tutte.length - 1]!;
}

/** "dicembre 2026" da "2026-12-02". */
export function meseAnno(iso: string): string {
  return new Date(iso + "T12:00:00").toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}
