import { describe, expect, it } from "vitest";
import { destinazioniPossibili, trasforma } from "./trasforma";
import { initialState, type AppState, type Recurring, type Scadenza } from "./types";

const OGGI = "2026-12-02";
const categorie = [{ id: "casa", nome: "Casa", icona: "home", colore: "#fff", budget: 0 }];
const affitto: Recurring = {
  id: "r1",
  nome: "Affitto",
  categoria: "casa",
  importo: 250,
  giorno: 14,
  attiva: true,
  cadenza: "mesi",
  intervallo: 1,
  inizio: "2026-09-14",
  fine: null,
  ultimaData: "2026-11-14",
};
const bollo: Scadenza = {
  id: "s1",
  nome: "Bollo",
  categoria: "casa",
  importo: 180,
  data: "2026-12-16",
  ogniMesi: 12,
  preavviso: 7,
  nota: "",
  archiviata: false,
};
const base: AppState = {
  ...initialState(),
  categorie,
  ricorrenti: [affitto],
  scadenze: [bollo],
  transazioni: [
    { id: "t-pass", importo: 30, categoria: "casa", data: "2026-11-20", nota: "Luce" },
    { id: "t-fut", importo: 90, categoria: "casa", data: "2027-01-10", nota: "" },
    {
      id: "t-aff",
      importo: 250,
      categoria: "casa",
      data: "2026-11-14",
      nota: "Affitto",
      ricorrenteId: "r1",
    },
  ],
};

describe("trasforma", () => {
  it("ricorrente → scadenza mensile alla prossima data (l'affitto da confermare a mano)", () => {
    const out = trasforma(base, { tipo: "ricorrente", id: "r1" }, "scadenza", "n1", OGGI);
    expect(out?.nuovo).toEqual({ tipo: "scadenza", id: "n1" });
    expect(out?.state.ricorrenti).toHaveLength(0);
    expect(out?.state.scadenze?.find((s) => s.id === "n1")).toMatchObject({
      nome: "Affitto",
      importo: 250,
      data: "2026-12-14",
      ogniMesi: 1,
    });
    // Le spese già registrate restano.
    expect(out?.state.transazioni.some((t) => t.id === "t-aff")).toBe(true);
  });

  it("ricorrente → programmata: solo la prossima volta", () => {
    const out = trasforma(base, { tipo: "ricorrente", id: "r1" }, "programmata", "n1", OGGI);
    expect(out?.state.transazioni.find((t) => t.id === "n1")).toMatchObject({
      data: "2026-12-14",
      importo: 250,
      nota: "Affitto",
    });
  });

  it("scadenza ripetuta → ricorrente con la stessa cadenza", () => {
    const out = trasforma(base, { tipo: "scadenza", id: "s1" }, "ricorrente", "n1", OGGI);
    expect(out?.state.scadenze).toHaveLength(0);
    expect(out?.state.ricorrenti.find((r) => r.id === "n1")).toMatchObject({
      giorno: 16,
      cadenza: "mesi",
      intervallo: 12,
      inizio: "2026-12-16",
    });
  });

  it("scadenza una tantum: non può diventare ricorrente", () => {
    const st = { ...base, scadenze: [{ ...bollo, ogniMesi: null }] };
    expect(destinazioniPossibili("scadenza", st.scadenze[0])).toEqual(["programmata"]);
    expect(trasforma(st, { tipo: "scadenza", id: "s1" }, "ricorrente", "n1", OGGI)).toBeNull();
  });

  it("scadenza → programmata alla sua data", () => {
    const out = trasforma(base, { tipo: "scadenza", id: "s1" }, "programmata", "n1", OGGI);
    expect(out?.state.transazioni.find((t) => t.id === "n1")?.data).toBe("2026-12-16");
  });

  it("programmata → ricorrente: sparisce e la registra la ricorrente", () => {
    const out = trasforma(base, { tipo: "transazione", id: "t-fut" }, "ricorrente", "n1", OGGI);
    expect(out?.state.transazioni.some((t) => t.id === "t-fut")).toBe(false);
    const r = out?.state.ricorrenti.find((x) => x.id === "n1");
    expect(r).toMatchObject({ inizio: "2027-01-10", giorno: 10, nome: "Casa" });
    expect(r?.ultimaData).toBeUndefined();
  });

  it("spesa già fatta → ricorrente: resta nello storico e non si recupera il passato", () => {
    const out = trasforma(base, { tipo: "transazione", id: "t-pass" }, "ricorrente", "n1", OGGI);
    expect(out?.state.transazioni.find((t) => t.id === "t-pass")?.ricorrenteId).toBe("n1");
    expect(out?.state.ricorrenti.find((x) => x.id === "n1")?.ultimaData).toBe(OGGI);
  });

  it("spesa → scadenza", () => {
    const out = trasforma(base, { tipo: "transazione", id: "t-fut" }, "scadenza", "n1", OGGI);
    expect(out?.state.transazioni.some((t) => t.id === "t-fut")).toBe(false);
    expect(out?.state.scadenze?.find((s) => s.id === "n1")).toMatchObject({
      data: "2027-01-10",
      ogniMesi: null,
      nome: "Casa",
    });
  });

  it("origine inesistente: null", () => {
    expect(trasforma(base, { tipo: "ricorrente", id: "x" }, "scadenza", "n1", OGGI)).toBeNull();
  });
});
