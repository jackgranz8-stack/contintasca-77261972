import { describe, expect, it } from "vitest";
import {
  eventoDa,
  elencoModifiche,
  fileIcs,
  linkGoogle,
  modificheDaCalendario,
  regolaRipetizione,
  titoloEvento,
} from "./calendario";
import type { Scadenza } from "./types";

const base: Scadenza = {
  id: "abc",
  nome: "Bollo auto, Panda",
  categoria: "auto",
  importo: 180,
  data: "2027-01-31",
  ogniMesi: 1,
  preavviso: 7,
  nota: "targa; XX",
  archiviata: false,
};

describe("evento del calendario", () => {
  it("file .ics: tutto il giorno, ripetizione, promemoria alle 9", () => {
    const ics = fileIcs(base, 2, new Date("2026-12-02T10:00:00Z"));
    expect(ics).toContain("UID:scadenza-abc@contintasca");
    expect(ics).toContain("SEQUENCE:2");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270131");
    expect(ics).toContain("DTEND;VALUE=DATE:20270201");
    expect(ics).toContain("RRULE:FREQ=MONTHLY;INTERVAL=1");
    expect(ics).toContain("TRIGGER:-PT159H");
    expect(ics).toContain(String.raw`SUMMARY:Bollo auto\, Panda`);
    expect(ics).toContain(String.raw`DESCRIPTION:targa\; XX\nAggiunta da Conti in Tasca`);
  });

  it("una tantum senza preavviso: niente ripetizione, promemoria la mattina stessa", () => {
    const ics = fileIcs({ ...base, ogniMesi: null, preavviso: 0 }, 1);
    expect(ics).not.toContain("RRULE");
    expect(ics).toContain("TRIGGER:PT9H");
  });

  it("ripetizione: annuale per i multipli di 12", () => {
    expect(regolaRipetizione(null)).toBeNull();
    expect(regolaRipetizione(3)).toBe("FREQ=MONTHLY;INTERVAL=3");
    expect(regolaRipetizione(24)).toBe("FREQ=YEARLY;INTERVAL=2");
  });

  it("link Google Calendar già compilato", () => {
    const url = new URL(linkGoogle({ ...base, ogniMesi: 12 }));
    expect(url.searchParams.get("dates")).toBe("20270131/20270201");
    expect(url.searchParams.get("recur")).toBe("RRULE:FREQ=YEARLY;INTERVAL=1");
  });

  it("titolo con importo solo se maggiore di zero", () => {
    expect(titoloEvento({ nome: "Revisione", importo: 0 })).toBe("Revisione");
    expect(titoloEvento({ nome: "Revisione", importo: 79 })).toMatch(/^Revisione · 79/);
  });
});

describe("avviso se il calendario va aggiornato", () => {
  const conEvento = { ...base, calendario: eventoDa(base) };

  it("mai aggiunta o invariata: nessun avviso", () => {
    expect(modificheDaCalendario(base)).toEqual([]);
    expect(modificheDaCalendario(conEvento)).toEqual([]);
  });

  it("le date successive della stessa serie (dopo 'Pagata') vanno bene", () => {
    expect(modificheDaCalendario({ ...conEvento, data: "2027-02-28" })).toEqual([]);
    expect(modificheDaCalendario({ ...conEvento, data: "2027-03-28" })).toEqual([]);
  });

  it("segnala cosa è cambiato", () => {
    const diff = modificheDaCalendario({ ...conEvento, data: "2027-02-15", importo: 200 });
    expect(diff).toEqual(["importo", "data"]);
    expect(elencoModifiche(["nome", "data", "importo"])).toBe("nome, data e importo");
  });

  it("aggiungere di nuovo aumenta la versione", () => {
    expect(eventoDa(conEvento).versione).toBe(2);
  });
});
