import { describe, expect, it } from "vitest";
import { categoriaPerDescrizione, fontiDescrizioni, suggerimentiDescrizione } from "./descrizioni";
import { initialState, type AppState } from "./types";

const stato: AppState = {
  ...initialState(),
  transazioni: [{ id: "t1", importo: 5, categoria: "cibo", data: "2026-11-01", nota: "Pizza" }],
  ricorrenti: [
    {
      id: "r1",
      nome: "Netflix",
      categoria: "abbonamenti",
      importo: 13,
      giorno: 5,
      attiva: true,
      cadenza: "mesi",
      intervallo: 1,
      inizio: "2026-09-05",
      fine: null,
    },
  ],
  scadenze: [
    {
      id: "s1",
      nome: "Bollo auto",
      categoria: "auto",
      importo: 180,
      data: "2027-03-01",
      ogniMesi: 12,
      preavviso: 7,
      nota: "",
      archiviata: false,
    },
  ],
};
const ids = ["cibo", "abbonamenti", "auto"];

describe("fontiDescrizioni", () => {
  it("unisce spese, ricorrenti e scadenze", () => {
    expect(fontiDescrizioni(stato).map((t) => t.nota)).toEqual(["Pizza", "Netflix", "Bollo auto"]);
  });
  it("la categoria si impara anche da ricorrenti e scadenze", () => {
    const fonti = fontiDescrizioni(stato);
    expect(categoriaPerDescrizione(fonti, "bollo auto", ids)).toBe("auto");
    expect(categoriaPerDescrizione(fonti, "Netflix", ids)).toBe("abbonamenti");
  });
  it("i suggerimenti propongono anche i loro nomi", () => {
    expect(suggerimentiDescrizione(fontiDescrizioni(stato), "bol")).toEqual(["Bollo auto"]);
  });
  it("senza ricorrenti né scadenze restituisce le spese così come sono", () => {
    const solo = { ...stato, ricorrenti: [], scadenze: [] };
    expect(fontiDescrizioni(solo)).toBe(solo.transazioni);
  });
});
