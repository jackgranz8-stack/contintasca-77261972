import { describe, expect, it } from "vitest";
import { FRANCHIGIA, VOCI_730, proponi730, riepilogo730 } from "./detrazioni730";
import type { Transaction } from "./types";

const spesa = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2),
  importo: 10,
  categoria: "c",
  data: "2026-03-10",
  nota: "",
  ...p,
});

describe("proposta della voce 730", () => {
  it.each([
    ["Farmacia", "sanitarie"],
    ["Visita oculista", "sanitarie"],
    ["Occhiali nuovi", "sanitarie"],
    ["Veterinario Fido", "veterinarie"],
    ["Mensa scolastica", "scuola"],
    ["Gita scolastica Roma", "scuola"],
    ["Retta asilo nido", "asilo-nido"],
    ["Tasse universitarie", "universita"],
    ["Piscina Marco", "sport-ragazzi"],
    ["Abbonamento treno", "trasporto-pubblico"],
    ["Interessi mutuo", "mutuo"],
    ["Polizza vita", "assicurazioni"],
    ["Onoranze funebri", "funebri"],
  ])("%s → %s", (descrizione, id) => {
    expect(proponi730(descrizione)?.id).toBe(id);
  });

  it.each(["Libri scolastici", "Scuola guida", "Mensa aziendale", "Pizza", "Benzina", "Netflix"])(
    "%s → nessuna",
    (descrizione) => {
      expect(proponi730(descrizione)).toBeNull();
    },
  );

  it("la categoria Salute basta per le sanitarie", () => {
    expect(proponi730("", "Salute")?.id).toBe("sanitarie");
    expect(proponi730("xyz", "Cibo")).toBeNull();
  });
});

describe("stima della detrazione", () => {
  it("sanitarie: 19% oltre la franchigia, contanti da verificare ma conteggiati", () => {
    const [r] = riepilogo730(
      [
        spesa({ importo: 500, detrazione: "sanitarie", tracciabile: true }),
        spesa({ importo: 100, detrazione: "sanitarie", tracciabile: false }),
      ],
      2026,
    );
    expect(r!.totale).toBe(600);
    expect(r!.daVerificare).toBe(100);
    expect(r!.nonValide).toBe(0);
    expect(r!.detrazione).toBeCloseTo((600 - FRANCHIGIA) * 0.19, 2);
  });

  it("veterinarie: tetto 550 e franchigia", () => {
    const [r] = riepilogo730([spesa({ importo: 900, detrazione: "veterinarie" })], 2026);
    expect(r!.detrazione).toBeCloseTo((550 - FRANCHIGIA) * 0.19, 2);
  });

  it("contanti dove serve la tracciabilità: esclusi", () => {
    const [r] = riepilogo730(
      [
        spesa({ importo: 300, detrazione: "scuola", tracciabile: true }),
        spesa({ importo: 200, detrazione: "scuola", tracciabile: false }),
      ],
      2026,
    );
    expect(r!.nonValide).toBe(200);
    expect(r!.detrazione).toBeCloseTo(300 * 0.19, 2);
  });

  it("solo l'anno scelto e solo le voci usate", () => {
    const righe = riepilogo730(
      [
        spesa({ importo: 50, detrazione: "sport-ragazzi", data: "2025-12-31" }),
        spesa({ importo: 50 }),
      ],
      2026,
    );
    expect(righe).toEqual([]);
  });

  it("ogni voce ha fonte e note", () => {
    for (const v of VOCI_730) {
      expect(v.fonte.nome.length).toBeGreaterThan(5);
      expect(v.note.length).toBeGreaterThan(0);
    }
  });
});
