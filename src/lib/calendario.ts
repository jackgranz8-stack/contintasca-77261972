/**
 * "+ CALENDARIO": mette una scadenza nel calendario personale (Apple, Google,
 * Outlook) e si ricorda cosa ci ha messo, per avvisare quando va aggiornato.
 *
 * Nessun server: l'evento è un file .ics creato sul momento (Apple, Outlook)
 * oppure un link già compilato (Google Calendar). È una copia: se la scadenza
 * cambia, il calendario non si aggiorna da solo.
 */
import { aggiungiMesi } from "./scadenze";
import type { EventoCalendario, Scadenza } from "./types";

export type AppCalendario = "apple" | "google" | "outlook";

export const APP_CALENDARIO: { id: AppCalendario; nome: string; nota: string }[] = [
  { id: "apple", nome: "Calendario Apple", nota: "iPhone, iPad e Mac" },
  { id: "google", nome: "Google Calendar", nota: "Android e web" },
  { id: "outlook", nome: "Outlook", nota: "Scarica l'evento e aprilo" },
];

const CHIAVE = "ct.calendario";

/** Calendario scelto l'ultima volta su questo dispositivo (null = mai scelto). */
export function calendarioPreferito(): AppCalendario | null {
  try {
    const v = localStorage.getItem(CHIAVE);
    return v === "apple" || v === "google" || v === "outlook" ? v : null;
  } catch {
    return null;
  }
}

export function salvaCalendarioPreferito(app: AppCalendario | null) {
  try {
    if (app) localStorage.setItem(CHIAVE, app);
    else localStorage.removeItem(CHIAVE);
  } catch {
    /* archiviazione non disponibile: si richiederà la scelta */
  }
}

/** Calendario da proporre per primo in base al dispositivo. */
export function calendarioDelDispositivo(
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
): AppCalendario {
  if (/iPhone|iPad|iPod|Macintosh/.test(ua)) return "apple";
  if (/Windows/.test(ua)) return "outlook";
  return "google";
}

/** Le tre app, con quella del dispositivo per prima. */
export function appInOrdine(): typeof APP_CALENDARIO {
  const prima = calendarioDelDispositivo();
  return [...APP_CALENDARIO].sort((a, b) => Number(b.id === prima) - Number(a.id === prima));
}

// ---------------------------------------------------------------- evento

const compatta = (iso: string) => iso.replace(/-/g, "");
const giornoDopo = (iso: string) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
};

const euro = (n: number) =>
  n.toLocaleString("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: n % 1 ? 2 : 0,
  });

/** Titolo dell'evento: "Bollo auto · 180 €" (solo il nome se l'importo è 0). */
export function titoloEvento(s: Pick<Scadenza, "nome" | "importo">): string {
  return s.importo > 0 ? `${s.nome} · ${euro(s.importo)}` : s.nome;
}

/** Regola di ripetizione: annuale se i mesi sono multipli di 12. */
export function regolaRipetizione(ogniMesi: number | null): string | null {
  if (!ogniMesi) return null;
  if (ogniMesi % 12 === 0) return `FREQ=YEARLY;INTERVAL=${ogniMesi / 12}`;
  return `FREQ=MONTHLY;INTERVAL=${ogniMesi}`;
}

const descrizione = (s: Scadenza) =>
  [s.nota?.trim(), "Aggiunta da Conti in Tasca"].filter(Boolean).join("\n");

/** Testo sicuro per un file .ics (virgole, punti e virgola, a capo). */
const testoIcs = (t: string) =>
  t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Righe .ics lunghe più di 75 caratteri vanno spezzate. */
const piega = (riga: string) => {
  const parti: string[] = [];
  let resto = riga;
  while (resto.length > 74) {
    parti.push(resto.slice(0, 74));
    resto = " " + resto.slice(74);
  }
  parti.push(resto);
  return parti.join("\r\n");
};

/**
 * File .ics dell'evento: tutto il giorno, ripetuto come la scadenza,
 * promemoria alle 9 del mattino "preavviso" giorni prima.
 */
export function fileIcs(s: Scadenza, versione: number, adesso = new Date()): string {
  const stamp = adesso
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const regola = regolaRipetizione(s.ogniMesi);
  // Per un evento di tutto il giorno il promemoria parte dalla mezzanotte:
  // 9 ore dopo, meno i giorni di preavviso.
  const ore = s.preavviso * 24 - 9;
  const trigger = ore > 0 ? `-PT${ore}H` : `PT${-ore}H`;
  const righe = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Conti in Tasca//Scadenze//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:scadenza-${s.id}@contintasca`,
    `SEQUENCE:${versione}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compatta(s.data)}`,
    `DTEND;VALUE=DATE:${giornoDopo(s.data)}`,
    `SUMMARY:${testoIcs(titoloEvento(s))}`,
    `DESCRIPTION:${testoIcs(descrizione(s))}`,
    "TRANSP:TRANSPARENT",
    ...(regola ? [`RRULE:${regola}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${testoIcs(titoloEvento(s))}`,
    `TRIGGER:${trigger}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return righe.map(piega).join("\r\n") + "\r\n";
}

/** Link di Google Calendar con l'evento già compilato. */
export function linkGoogle(s: Scadenza): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: titoloEvento(s),
    dates: `${compatta(s.data)}/${giornoDopo(s.data)}`,
    details: descrizione(s),
  });
  const regola = regolaRipetizione(s.ogniMesi);
  if (regola) p.set("recur", `RRULE:${regola}`);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

const nomeFile = (s: Scadenza) =>
  (s.nome
    .normalize("NFD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-") || "scadenza") + ".ics";

/** Apre l'evento nell'app scelta. Va chiamata direttamente dal tocco. */
export function apriNelCalendario(s: Scadenza, app: AppCalendario, versione: number) {
  if (app === "google") {
    window.open(linkGoogle(s), "_blank", "noopener");
    return;
  }
  const ics = fileIcs(s, versione);
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) {
    // Su iPhone e iPad Safari apre direttamente "Aggiungi evento". Un attimo
    // di attesa lascia all'app il tempo di salvare prima di cambiare pagina.
    const url = "data:text/calendar;charset=utf-8," + encodeURIComponent(ics);
    setTimeout(() => {
      window.location.href = url;
    }, 400);
    return;
  }
  // Computer e Android: si scarica il file, che si apre con il calendario.
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeFile(s);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Copia da salvare nella scadenza dopo averla messa nel calendario. */
export function eventoDa(s: Scadenza): EventoCalendario {
  return {
    nome: s.nome,
    importo: s.importo,
    data: s.data,
    ogniMesi: s.ogniMesi,
    preavviso: s.preavviso,
    versione: (s.calendario?.versione ?? 0) + 1,
  };
}

/**
 * La data è ancora quella del calendario? Per una scadenza che si ripete,
 * va bene anche una delle date successive della stessa serie (succede dopo
 * averla segnata pagata).
 */
function stessaSerie(evento: EventoCalendario, data: string): boolean {
  if (evento.data === data) return true;
  if (!evento.ogniMesi || data < evento.data) return false;
  // Stessi passi dell'app quando si segna pagata (31/1 → 28/2 → 28/3…).
  let d = evento.data;
  for (let k = 0; k < 1200 && d < data; k++) d = aggiungiMesi(d, evento.ogniMesi);
  return d === data;
}

/**
 * Cosa è cambiato rispetto all'evento nel calendario (vuoto = tutto allineato,
 * o scadenza mai messa nel calendario).
 */
export function modificheDaCalendario(
  s: Pick<Scadenza, "nome" | "importo" | "data" | "ogniMesi" | "preavviso" | "calendario">,
): string[] {
  const e = s.calendario;
  if (!e) return [];
  const diff: string[] = [];
  if (e.nome !== s.nome) diff.push("nome");
  if (Math.abs(e.importo - s.importo) > 0.004) diff.push("importo");
  if ((e.ogniMesi ?? null) !== (s.ogniMesi ?? null)) diff.push("ripetizione");
  if (!stessaSerie(e, s.data)) diff.push("data");
  if (e.preavviso !== s.preavviso) diff.push("promemoria");
  return diff;
}

/** "data e importo", "nome, data e importo". */
export function elencoModifiche(diff: string[]): string {
  if (diff.length <= 1) return diff[0] ?? "";
  return `${diff.slice(0, -1).join(", ")} e ${diff[diff.length - 1]}`;
}
