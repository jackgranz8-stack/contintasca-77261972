import { describe, expect, it } from "vitest";
import {
  PROSSIMA_REVISIONE,
  REGOLE,
  VERIFICATA_IL,
  prossimaDataFissa,
  regolaPerNome,
  scadenzaBollo,
  scadenzaRevisione,
} from "./scadenzeDiLegge";
import { PREAVVISI, RIPETIZIONI } from "./scadenze";

describe("riconoscimento dal nome", () => {
  it.each([
    ["Bollo Panda", "bollo-auto"],
    ["revisione auto", "revisione-veicolo"],
    ["Revisione caldaia", "caldaia"],
    ["Bollino blu caldaia", "caldaia"],
    ["Assicurazione auto Fiat", "rc-auto"],
    ["RCA moto", "rc-auto"],
    ["Rinnovo patente", "patente"],
    ["Carta d'identità Giulia", "carta-identita"],
    ["Passaporto", "passaporto"],
    ["IMU seconda casa", "imu"],
    ["Dichiarazione dei redditi", "730"],
    ["Canone Rai", "canone-rai"],
    ["Tessera sanitaria", "tessera-sanitaria"],
    ["ISEE", "isee"],
  ])("%s → %s", (nome, id) => {
    expect(regolaPerNome(nome)?.id).toBe(id);
  });

  it.each(["Marca da bollo", "Assicurazione casa", "Affitto", "Netflix", "ab"])(
    "%s → nessuna",
    (nome) => {
      expect(regolaPerNome(nome)).toBeNull();
    },
  );
});

describe("calcoli delle date", () => {
  it("revisione: +2 anni dall'ultima, +4 dall'immatricolazione, a fine mese", () => {
    expect(scadenzaRevisione("2024-09", false)).toBe("2026-09-30");
    expect(scadenzaRevisione("2023-02", true)).toBe("2027-02-28");
    expect(scadenzaRevisione("", false)).toBeNull();
  });

  it("bollo: entro la fine del mese dopo la scadenza, il prossimo da oggi", () => {
    expect(scadenzaBollo(4, "2026-12-02")).toBe("2027-05-31");
    expect(scadenzaBollo(11, "2026-12-02")).toBe("2026-12-31");
    expect(scadenzaBollo(12, "2026-12-02")).toBe("2027-01-31");
  });

  it("date fisse: la prossima da oggi", () => {
    expect(prossimaDataFissa(["06-16", "12-16"], "2026-12-02")).toBe("2026-12-16");
    expect(prossimaDataFissa(["06-16", "12-16"], "2026-12-17")).toBe("2027-06-16");
    expect(prossimaDataFissa(["09-30"], "2026-12-02")).toBe("2027-09-30");
  });
});

describe("tabella", () => {
  it("ogni voce ha fonte, regola e valori che il modulo sa mostrare", () => {
    const ids = new Set<string>();
    for (const r of REGOLE) {
      expect(ids.has(r.id)).toBe(false);
      ids.add(r.id);
      expect(r.fonte.nome.length).toBeGreaterThan(5);
      expect(r.regola.length).toBeGreaterThan(20);
      expect(RIPETIZIONI).toContain(r.ogniMesi);
      expect(PREAVVISI).toContain(r.preavviso);
      if (r.calcolo?.tipo === "eta") {
        for (const f of r.calcolo.fasce) expect(RIPETIZIONI).toContain(f.ogniMesi);
      }
    }
  });

  it("le date di verifica sono coerenti", () => {
    expect(PROSSIMA_REVISIONE > VERIFICATA_IL).toBe(true);
  });
});
