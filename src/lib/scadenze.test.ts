import { describe, expect, it } from "vitest";
import {
  aggiungiMesi,
  dateTra,
  etichettaDistanza,
  etichettaRipetizione,
  eventiTra,
  fondoMensile,
  prossimiEventi,
  raggruppaEventi,
  totaleEventi,
  occorrenzeTra,
  raggruppa,
  scadute,
  segnaPagata,
  totaleProssimiGiorni,
} from "./scadenze";
import { initialState, type AppState, type Recurring, type Scadenza } from "./types";

const sc = (over: Partial<Scadenza> = {}): Scadenza => ({
  id: "s1",
  nome: "Bollo auto",
  categoria: "auto",
  importo: 180,
  data: "2026-12-16",
  ogniMesi: 12,
  preavviso: 7,
  nota: "",
  archiviata: false,
  ...over,
});

const OGGI = "2026-12-02";

describe("aggiungiMesi", () => {
  it("tiene lo stesso giorno", () => {
    expect(aggiungiMesi("2026-12-16", 12)).toBe("2027-12-16");
    expect(aggiungiMesi("2026-11-30", 3)).toBe("2027-02-28");
  });
  it("a fine mese non sconfina nel mese dopo", () => {
    expect(aggiungiMesi("2027-01-31", 1)).toBe("2027-02-28");
    expect(aggiungiMesi("2028-01-31", 1)).toBe("2028-02-29");
  });
});

describe("dateTra", () => {
  it("una tantum: una sola data, se nell'intervallo", () => {
    const s = sc({ ogniMesi: null });
    expect(dateTra(s, "2026-12-01", "2026-12-31")).toEqual(["2026-12-16"]);
    expect(dateTra(s, "2027-01-01", "2027-12-31")).toEqual([]);
  });
  it("ripetuta: anche le date successive", () => {
    const s = sc({ ogniMesi: 6 });
    expect(dateTra(s, "2026-12-01", "2027-12-31")).toEqual([
      "2026-12-16",
      "2027-06-16",
      "2027-12-16",
    ]);
  });
  it("le archiviate non compaiono", () => {
    expect(dateTra(sc({ archiviata: true }), "2026-01-01", "2030-01-01")).toEqual([]);
  });
});

describe("occorrenzeTra", () => {
  it("segna come 'prossima' solo la data salvata", () => {
    const occ = occorrenzeTra([sc({ ogniMesi: 1 })], "2026-12-01", "2027-01-31");
    expect(occ.map((o) => [o.data, o.prossima])).toEqual([
      ["2026-12-16", true],
      ["2027-01-16", false],
    ]);
  });
});

describe("totali", () => {
  it("prossimi 30 giorni, ripetizioni comprese", () => {
    const lista = [
      sc({ id: "a", importo: 100, data: "2026-12-10", ogniMesi: null }),
      sc({ id: "b", importo: 20, data: "2026-12-05", ogniMesi: 1 }),
      sc({ id: "c", importo: 999, data: "2027-03-01" }),
      sc({ id: "d", importo: 50, data: "2026-11-20" }), // scaduta: non conta qui
    ];
    // 2/12 → 31/12 compreso: a (100) + b il 5/12 (20). b il 5/1 è fuori.
    expect(totaleProssimiGiorni(lista, 30, OGGI)).toEqual({ totale: 120, numero: 2 });
  });
  it("fondo mensile = scadenze dei prossimi 12 mesi / 12", () => {
    const lista = [
      sc({ id: "a", importo: 180, data: "2026-12-16", ogniMesi: 12 }),
      sc({ id: "b", importo: 300, data: "2027-03-01", ogniMesi: 6 }), // marzo + settembre
      sc({ id: "c", importo: 500, data: "2028-06-01", ogniMesi: null }), // fuori dai 12 mesi
    ];
    expect(fondoMensile(lista, OGGI)).toBe(65); // (180 + 600) / 12
  });
});

describe("raggruppa", () => {
  it("divide in scadute, questo mese, 3 mesi, più avanti", () => {
    const g = raggruppa(
      [
        sc({ id: "1", nome: "Dopo", data: "2027-06-01" }),
        sc({ id: "2", nome: "Scaduta", data: "2026-11-15" }),
        sc({ id: "3", nome: "Mese", data: "2026-12-31" }),
        sc({ id: "4", nome: "Tre", data: "2027-02-10" }),
        sc({ id: "5", nome: "Archiviata", data: "2026-12-20", archiviata: true }),
      ],
      OGGI,
    );
    expect(g.map((x) => [x.chiave, x.voci.map((v) => v.nome)])).toEqual([
      ["scadute", ["Scaduta"]],
      ["mese", ["Mese"]],
      ["tre-mesi", ["Tre"]],
      ["dopo", ["Dopo"]],
    ]);
  });
  it("scadute: solo quelle passate e non archiviate", () => {
    expect(scadute([sc({ data: "2026-12-01" }), sc({ id: "x", data: OGGI })], OGGI)).toHaveLength(
      1,
    );
  });
});

describe("segnaPagata", () => {
  const stato = (s: Scadenza): AppState => ({ ...initialState(), scadenze: [s] });

  it("crea la spesa collegata e sposta la scadenza alla volta dopo", () => {
    const out = segnaPagata(stato(sc()), "s1", { importo: 182.5, data: "2026-12-20" });
    expect(out.transazioni).toHaveLength(1);
    expect(out.transazioni[0]).toMatchObject({
      importo: 182.5,
      categoria: "auto",
      data: "2026-12-20",
      nota: "Bollo auto",
      scadenzaId: "s1",
    });
    // Parte dalla data di scadenza, non da quella del pagamento.
    expect(out.scadenze?.[0]?.data).toBe("2027-12-16");
    expect(out.scadenze?.[0]?.archiviata).toBe(false);
  });

  it("una tantum: la archivia", () => {
    const out = segnaPagata(stato(sc({ ogniMesi: null })), "s1", { importo: 50, data: OGGI });
    expect(out.scadenze?.[0]).toMatchObject({ archiviata: true, data: "2026-12-16" });
  });

  it("id sconosciuto: nessun cambiamento", () => {
    const s = stato(sc());
    expect(segnaPagata(s, "nope", { importo: 1, data: OGGI })).toBe(s);
  });

  it("funziona anche con stati salvati prima delle scadenze", () => {
    const { scadenze: _nessuna, ...vecchio } = initialState();
    expect(segnaPagata(vecchio, "s1", { importo: 1, data: OGGI })).toBe(vecchio);
  });
});

describe("etichette", () => {
  it("ripetizione", () => {
    expect(etichettaRipetizione(null)).toBe("una tantum");
    expect(etichettaRipetizione(1)).toBe("ogni mese");
    expect(etichettaRipetizione(3)).toBe("ogni 3 mesi");
    expect(etichettaRipetizione(12)).toBe("ogni anno");
    expect(etichettaRipetizione(24)).toBe("ogni 2 anni");
  });
  it("distanza", () => {
    expect(etichettaDistanza(OGGI, OGGI)).toBe("oggi");
    expect(etichettaDistanza("2026-12-03", OGGI)).toBe("domani");
    expect(etichettaDistanza("2026-12-16", OGGI)).toBe("tra 14 giorni");
    expect(etichettaDistanza("2026-12-01", OGGI)).toBe("scaduta ieri");
    expect(etichettaDistanza("2026-11-15", OGGI)).toBe("scaduta da 17 giorni");
  });
});

describe("eventi: scadenze + ricorrenti + programmate", () => {
  const ric: Recurring = {
    id: "r1",
    nome: "Affitto",
    categoria: "casa",
    importo: 500,
    giorno: 5,
    attiva: true,
    cadenza: "mesi",
    intervallo: 1,
    inizio: "2026-01-05",
    fine: null,
  };
  const categorie = [
    { id: "casa", nome: "Casa", icona: "home", colore: "#fff", budget: 0 },
    { id: "auto", nome: "Auto", icona: "car", colore: "#fff", budget: 0 },
  ];
  const stato: AppState = {
    ...initialState(),
    categorie,
    ricorrenti: [ric, { ...ric, id: "r2", nome: "In pausa", attiva: false }],
    scadenze: [sc()],
    transazioni: [
      { id: "t1", importo: 30, categoria: "auto", data: "2026-12-20", nota: "Gomme" },
      { id: "t2", importo: 10, categoria: "auto", data: "2026-11-30", nota: "Passata" },
      {
        id: "t3",
        importo: 500,
        categoria: "casa",
        data: "2026-11-05",
        nota: "Affitto",
        ricorrenteId: "r1",
      },
    ],
  };

  it("eventiTra: dicembre", () => {
    const ev = eventiTra(stato, "2026-11-01", "2026-12-31", OGGI);
    // L'affitto di novembre è già una spesa vera (t3): conta solo quello di dicembre.
    expect(ev.map((e) => [e.tipo, e.data, e.nome])).toEqual([
      ["ricorrente", "2026-12-05", "Affitto"],
      ["scadenza", "2026-12-16", "Bollo auto"],
      ["programmata", "2026-12-20", "Gomme"],
    ]);
  });

  it("eventiTra: le ricorrenti compaiono nei mesi futuri, quelle in pausa no", () => {
    const ev = eventiTra(stato, "2027-01-01", "2027-01-31", OGGI);
    expect(ev.map((e) => [e.tipo, e.nome])).toEqual([["ricorrente", "Affitto"]]);
  });

  it("prossimiEventi: tutte le date fino a 3 mesi, poi solo la prossima", () => {
    const ev = prossimiEventi(stato, OGGI);
    expect(ev.map((e) => [e.tipo, e.data])).toEqual([
      ["ricorrente", "2026-12-05"],
      ["scadenza", "2026-12-16"],
      ["programmata", "2026-12-20"],
      ["ricorrente", "2027-01-05"],
      ["ricorrente", "2027-02-05"],
    ]);
  });

  it("prossimiEventi: oltre i 3 mesi compare la prossima data di ciò che manca", () => {
    const lontano: AppState = { ...stato, scadenze: [sc({ data: "2027-06-01" })] };
    const sc6 = prossimiEventi(lontano, OGGI).filter((e) => e.tipo === "scadenza");
    expect(sc6.map((e) => e.data)).toEqual(["2027-06-01"]);
  });

  it("totale dei prossimi 30 giorni con tutti i tipi", () => {
    // 2/12 → 31/12: affitto 500 + bollo 180 + gomme 30.
    expect(totaleEventi(stato, 30, OGGI)).toEqual({ totale: 710, numero: 3 });
  });

  it("raggruppaEventi", () => {
    const g = raggruppaEventi(prossimiEventi(stato, OGGI), OGGI);
    expect(g.map((x) => [x.chiave, x.voci.length])).toEqual([
      ["mese", 3],
      ["tre-mesi", 2],
    ]);
  });

  it("prossimiEventi salta le date di una ricorrente già registrate", () => {
    const conRegistrata: AppState = {
      ...stato,
      transazioni: [
        ...stato.transazioni,
        {
          id: "t4",
          importo: 500,
          categoria: "casa",
          data: "2026-12-05",
          nota: "Affitto",
          ricorrenteId: "r1",
        },
      ],
    };
    const r = prossimiEventi(conRegistrata, OGGI).filter((e) => e.tipo === "ricorrente");
    expect(r.map((e) => e.data)).toEqual(["2027-01-05", "2027-02-05"]);
  });
});
