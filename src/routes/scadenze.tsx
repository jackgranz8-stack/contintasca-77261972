import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  List,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { modificheDaCalendario } from "@/lib/calendario";
import { useApp } from "@/lib/store";
import { iconFor } from "@/lib/icons";
import { MONTHS, currentMonth, eur, monthLabel, shiftMonth, todayISO } from "@/lib/format";
import {
  etichettaCadenza,
  fromISO,
  prossimaOccorrenza,
  toISO,
  ultimoGiornoDelMese,
} from "@/lib/ricorrenze";
import {
  attive,
  etichettaDistanza,
  eventiTra,
  fondoMensile,
  prossimiEventi,
  scadute,
  totaleEventi,
  type Evento,
  type TipoEvento,
} from "@/lib/scadenze";
import type { Recurring, Scadenza, Transaction } from "@/lib/types";
import type { Rif } from "@/lib/trasforma";
import { useIsDesktop } from "@/hooks/use-desktop";
import { ConfirmPopup } from "@/components/ConfirmPopup";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { AddExpenseModal, type TipoInserimento } from "@/components/AddExpenseModal";
import { EditRecurringModal } from "@/components/EditRecurringModal";
import { PagaScadenzaModal, ScadenzaModal } from "@/components/ScadenzaModal";

export const Route = createFileRoute("/scadenze")({
  head: () => ({
    meta: [
      { title: "Scadenze e spese in arrivo — Conti in Tasca" },
      {
        name: "description",
        content: "Scadenze, spese ricorrenti e spese future in un unico calendario.",
      },
    ],
  }),
  component: ScadenzePage,
});

const GIORNI = ["L", "M", "M", "G", "V", "S", "D"];

/** Le 6 settimane (42 giorni) del calendario del mese, da lunedì. */
function giorniCalendario(mk: string): string[] {
  const [y, m] = mk.split("-").map(Number) as [number, number];
  const primo = new Date(y, m - 1, 1);
  const spostamento = (primo.getDay() + 6) % 7; // lunedì = 0
  const inizio = new Date(y, m - 1, 1 - spostamento);
  return Array.from({ length: 42 }, (_, i) =>
    toISO(new Date(inizio.getFullYear(), inizio.getMonth(), inizio.getDate() + i)),
  );
}

/** "16 dicembre" */
const giornoEsteso = (iso: string) => {
  const d = fromISO(iso);
  return `${d.getDate()} ${(MONTHS[d.getMonth()] ?? "").toLowerCase()}`;
};

/** Cosa sta per essere eliminato (una delle tre cose). */
type DaEliminare = { tipo: TipoEvento; id: string; nome: string };

/** Importo breve per le caselle del calendario: "250€", "1,2k". */
const eurBreve = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")}k` : `${Math.round(n)}€`;

/** Peso mensile di una ricorrente (le settimanali portate al mese). */
const alMese = (r: Recurring) =>
  r.cadenza === "settimane"
    ? (r.importo * 52) / 12 / Math.max(1, r.intervallo)
    : r.importo / Math.max(1, r.intervallo);

/*
 * SEZIONE SCADENZE
 *
 * Tutto ciò che deve ancora arrivare: scadenze (si segnano pagate), spese
 * ricorrenti (si registrano da sole) e spese con data futura.
 *
 * Tre viste, poche parole:
 * - IN ARRIVO: un'unica lista in ordine di data. Si vede tutto ciò che cade
 *   entro fine mese, il resto con "Mostra tutte".
 * - CALENDARIO: il mese con, in ogni giorno, quanto c'è da pagare (più il
 *   giorno è carico, più la casella è colorata) e il totale del mese. Toccando
 *   un giorno se ne vede l'elenco sotto.
 * - RICORRENTI: le regole automatiche, con il totale al mese, da mettere in
 *   pausa o modificare.
 * Su computer il calendario sta sempre a sinistra e a destra si sceglie fra
 * "In arrivo" e "Ricorrenti"; sul telefono le tre viste sono linguette.
 */
function ScadenzePage() {
  const { state, deleteScadenza, deleteRecurring, updateRecurring, deleteTransaction } = useApp();
  const oggi = todayISO();
  const lista = useMemo(() => attive(state), [state]);
  const desk = useIsDesktop();

  const [scheda, setScheda] = useState<"arrivo" | "calendario" | "ricorrenti">("arrivo");
  const [mese, setMese] = useState(currentMonth());
  const [giornoSel, setGiornoSel] = useState<string | null>(null);
  const [tutteArrivo, setTutteArrivo] = useState(false);
  const [tutteRic, setTutteRic] = useState(false);
  // Riga aperta con lo swipe (telefono): una alla volta, come nel resto dell'app.
  const [swipeAperto, setSwipeAperto] = useState<string | null>(null);

  const [formAperto, setFormAperto] = useState(false);
  const [daModificare, setDaModificare] = useState<Scadenza | null>(null);
  const [dataNuova, setDataNuova] = useState<string | null>(null);
  const [daPagare, setDaPagare] = useState<Scadenza | null>(null);
  /* Inserimento: sempre lo stesso foglio della spesa, con il tipo già scelto. */
  const [nuovo, setNuovo] = useState<{ tipo: TipoInserimento; data: string | null } | null>(null);
  const [ricDaModificare, setRicDaModificare] = useState<Recurring | null>(null);
  const [txDaModificare, setTxDaModificare] = useState<Transaction | null>(null);
  const [daEliminare, setDaEliminare] = useState<DaEliminare | null>(null);

  /*
   * Dopo "Trasforma in" si apre la finestra del nuovo oggetto, per ritoccarlo
   * (es. la ripetizione di una scadenza). Si aspetta che compaia nello stato.
   */
  const [daAprire, setDaAprire] = useState<Rif | null>(null);
  useEffect(() => {
    if (!daAprire) return;
    if (daAprire.tipo === "scadenza") {
      const x = (state.scadenze ?? []).find((v) => v.id === daAprire.id);
      if (!x) return;
      setDaModificare(x);
      setDataNuova(null);
      setFormAperto(true);
    } else if (daAprire.tipo === "ricorrente") {
      const x = state.ricorrenti.find((v) => v.id === daAprire.id);
      if (!x) return;
      setRicDaModificare(x);
    } else {
      const x = state.transazioni.find((v) => v.id === daAprire.id);
      if (!x) return;
      setTxDaModificare(x);
    }
    setDaAprire(null);
  }, [daAprire, state]);

  const categoria = (id: string) => state.categorie.find((c) => c.id === id);

  const prossimi = totaleEventi(state, 30, oggi);
  const fondo = fondoMensile(lista, oggi);
  const inRitardo = scadute(lista, oggi);
  const eventi = useMemo(() => prossimiEventi(state, oggi), [state, oggi]);
  /* Elenchi: si vede tutto ciò che cade entro fine mese; il resto su richiesta. */
  const fineMese = ultimoGiornoDelMese(currentMonth());
  const eventiMese = eventi.filter((e) => e.data <= fineMese);

  /* Calendario: le 6 settimane visibili e cosa cade in ogni giorno. */
  const giorni = useMemo(() => giorniCalendario(mese), [mese]);
  const evMese = useMemo(
    () => eventiTra(state, giorni[0] ?? oggi, giorni[41] ?? oggi, oggi),
    [state, giorni, oggi],
  );
  const perGiorno = useMemo(() => {
    const m = new Map<string, Evento[]>();
    for (const e of evMese) m.set(e.data, [...(m.get(e.data) ?? []), e]);
    // Le scadute del mese mostrato restano nel loro giorno, in rosso.
    for (const s of inRitardo) {
      if (s.data.startsWith(mese) && !(m.get(s.data) ?? []).some((e) => e.scadenza?.id === s.id)) {
        m.set(s.data, [
          ...(m.get(s.data) ?? []),
          {
            chiave: `sc:${s.id}:${s.data}`,
            tipo: "scadenza",
            data: s.data,
            nome: s.nome,
            importo: s.importo,
            categoria: s.categoria,
            prossima: true,
            scadenza: s,
          },
        ]);
      }
    }
    return m;
  }, [evMese, inRitardo, mese]);
  const totaleMese = [...perGiorno.entries()]
    .filter(([g]) => g.startsWith(mese))
    .reduce((a, [, ev]) => a + ev.reduce((b, e) => b + e.importo, 0), 0);
  const maxGiorno = Math.max(
    1,
    ...[...perGiorno.values()].map((ev) => ev.reduce((b, e) => b + e.importo, 0)),
  );

  /* Ricorrenti in ordine di prossima data (quelle in pausa in fondo). */
  const ricorrenti = useMemo(
    () =>
      [...state.ricorrenti]
        .map((r) => ({ r, prossima: r.attiva ? prossimaOccorrenza(r, oggi) : null }))
        .sort((a, b) =>
          a.prossima && b.prossima
            ? a.prossima < b.prossima
              ? -1
              : 1
            : a.prossima
              ? -1
              : b.prossima
                ? 1
                : a.r.nome.localeCompare(b.r.nome, "it"),
        ),
    [state.ricorrenti, oggi],
  );
  // Le ricorrenti che scattano entro fine mese; le altre (e quelle in pausa) su richiesta.
  const ricorrentiMese = ricorrenti.filter(({ prossima }) => prossima && prossima <= fineMese);
  const totaleRicMese = state.ricorrenti.filter((r) => r.attiva).reduce((a, r) => a + alMese(r), 0);

  const nuova = (data: string | null = null) => setNuovo({ tipo: "scadenza", data });
  const modifica = (e: Evento) => {
    if (e.scadenza) {
      setDaModificare(e.scadenza);
      setDataNuova(null);
      setFormAperto(true);
    } else if (e.ricorrente) setRicDaModificare(e.ricorrente);
    else if (e.transazione) setTxDaModificare(e.transazione);
  };
  const elimina = (e: Evento) => {
    const id = e.scadenza?.id ?? e.ricorrente?.id ?? e.transazione?.id;
    if (id) setDaEliminare({ tipo: e.tipo, id, nome: e.nome });
  };

  const iconaCategoria = (id: string, size = 15, piccola = false) => {
    const c = categoria(id);
    const Icon = iconFor(c?.icona ?? "wallet");
    const colore = c?.colore ?? "#9AA6A0";
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full ${piccola ? "h-8 w-8" : "h-9 w-9"}`}
        style={{ backgroundColor: `${colore}22`, color: colore }}
      >
        <Icon size={size} />
      </span>
    );
  };

  /* ---------- una riga: nome, quando, importo; poco altro ---------- */
  const riga = (e: Evento) => {
    const scaduta = e.tipo === "scadenza" && e.prossima && e.data < oggi;
    const corpo = (
      <>
        {iconaCategoria(e.categoria)}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm">
            <span className="truncate">{e.nome}</span>
            {e.tipo === "ricorrente" && (
              <Repeat
                size={12}
                className="shrink-0 text-muted-foreground"
                aria-label="Si registra da sola"
              />
            )}
            {e.scadenza?.calendario &&
              (modificheDaCalendario(e.scadenza).length > 0 ? (
                <CalendarClock
                  size={12}
                  className="shrink-0 text-warn"
                  aria-label="Da aggiornare nel tuo calendario"
                />
              ) : (
                <CalendarCheck
                  size={12}
                  className="shrink-0 text-muted-foreground"
                  aria-label="Nel tuo calendario"
                />
              ))}
          </p>
          <p className={`text-[11px] ${scaduta ? "text-danger" : "text-muted-foreground"}`}>
            {giornoEsteso(e.data)} · {etichettaDistanza(e.data, oggi)}
          </p>
        </div>
        <span className="text-sm font-semibold whitespace-nowrap">{eur(e.importo)}</span>
        <div className="hidden items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 desk:flex">
          <button
            type="button"
            onClick={() => modifica(e)}
            title="Modifica"
            aria-label={`Modifica ${e.nome}`}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => elimina(e)}
            title="Elimina"
            aria-label={`Elimina ${e.nome}`}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-danger/15 hover:text-danger"
          >
            <Trash2 size={14} />
          </button>
        </div>
        {e.tipo === "scadenza" && e.prossima && e.scadenza ? (
          <button
            type="button"
            onClick={() => setDaPagare(e.scadenza ?? null)}
            className={`w-[60px] rounded-lg py-1 text-xs font-medium ${
              scaduta ? "lime-fill" : "border border-border hover:border-primary hover:text-primary"
            }`}
          >
            Pagata
          </button>
        ) : (
          <span className="hidden w-[60px] desk:block" aria-hidden />
        )}
      </>
    );
    if (desk) {
      return (
        <li
          key={e.chiave}
          onDoubleClick={() => modifica(e)}
          className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/50"
        >
          {corpo}
        </li>
      );
    }
    // Telefono: tocco = modifica, swipe a sinistra = elimina.
    return (
      <li key={e.chiave}>
        <SwipeToDelete
          id={e.chiave}
          openId={swipeAperto}
          onOpenChange={setSwipeAperto}
          className="rounded-xl"
          label={`Elimina ${e.nome}`}
          onDelete={() => elimina(e)}
        >
          <div
            onClick={(ev) => {
              if (!(ev.target as HTMLElement).closest("button")) modifica(e);
            }}
            className="flex items-center gap-3 px-2 py-2"
          >
            {corpo}
          </div>
        </SwipeToDelete>
      </li>
    );
  };

  const mostraTutte = (aperto: boolean, nascoste: number, set: (v: boolean) => void) =>
    nascoste > 0 || aperto ? (
      <button
        type="button"
        onClick={() => set(!aperto)}
        className="mt-1 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs text-muted-foreground hover:bg-surface-2/60 hover:text-foreground"
      >
        {aperto ? "Mostra meno" : `Mostra tutte (${nascoste} in più)`}
        <ChevronDown size={14} className={aperto ? "rotate-180" : ""} />
      </button>
    ) : null;

  /* ---------- IN ARRIVO ---------- */
  const evGiorno = giornoSel ? (perGiorno.get(giornoSel) ?? []) : [];
  const listaArrivo = (
    <div>
      {eventi.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted-foreground">Niente in arrivo.</p>
          <button
            type="button"
            onClick={() => nuova()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs hover:border-primary hover:text-primary"
          >
            <Plus size={14} /> Aggiungi una scadenza
          </button>
        </div>
      ) : (
        <>
          {!tutteArrivo && eventiMese.length === 0 && (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Niente entro la fine del mese.
            </p>
          )}
          <ul className="space-y-0.5">{(tutteArrivo ? eventi : eventiMese).map(riga)}</ul>
          {mostraTutte(tutteArrivo, eventi.length - eventiMese.length, setTutteArrivo)}
        </>
      )}
    </div>
  );

  /* ---------- RICORRENTI ---------- */
  const listaRicorrenti = (
    <div>
      <div className="mb-2 flex items-center gap-2 px-2">
        <p className="text-xs text-muted-foreground">
          Circa{" "}
          <span className="font-semibold text-foreground">{eur(Math.round(totaleRicMese))}</span> al
          mese
        </p>
        <button
          type="button"
          onClick={() => setNuovo({ tipo: "ricorrente", data: null })}
          className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <Plus size={13} /> Aggiungi
        </button>
      </div>
      {ricorrenti.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-muted-foreground">
          Nessuna spesa ricorrente.
        </p>
      ) : (
        <>
          <ul className="space-y-0.5">
            {(tutteRic ? ricorrenti : ricorrentiMese).map(({ r, prossima }) => (
              <li key={r.id}>
                <SwipeToDelete
                  id={`ric:${r.id}`}
                  openId={swipeAperto}
                  onOpenChange={setSwipeAperto}
                  className="rounded-xl"
                  label={`Elimina ${r.nome}`}
                  onDelete={() => setDaEliminare({ tipo: "ricorrente", id: r.id, nome: r.nome })}
                >
                  <div
                    onClick={(ev) => {
                      if (!(ev.target as HTMLElement).closest("button")) setRicDaModificare(r);
                    }}
                    className="group flex cursor-pointer items-center gap-3 px-2 py-2 hover:bg-surface-2/50"
                  >
                    <span className={r.attiva ? "" : "opacity-40"}>
                      {iconaCategoria(r.categoria)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm ${r.attiva ? "" : "text-muted-foreground"}`}>
                        {r.nome}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {r.attiva
                          ? `${etichettaCadenza(r)}${prossima ? ` · prossima ${giornoEsteso(prossima)}` : ""}`
                          : "In pausa"}
                      </p>
                    </div>
                    <span className="text-sm font-semibold whitespace-nowrap">
                      {eur(r.importo)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateRecurring(r.id, { attiva: !r.attiva })}
                      title={r.attiva ? "Metti in pausa" : "Riattiva"}
                      aria-label={r.attiva ? `Metti in pausa ${r.nome}` : `Riattiva ${r.nome}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                    >
                      {r.attiva ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                  </div>
                </SwipeToDelete>
              </li>
            ))}
          </ul>
          {!tutteRic && ricorrentiMese.length === 0 && (
            <p className="px-2 py-3 text-xs text-muted-foreground">
              Nessuna entro la fine del mese.
            </p>
          )}
          {mostraTutte(tutteRic, ricorrenti.length - ricorrentiMese.length, setTutteRic)}
        </>
      )}
    </div>
  );

  /* ---------- CALENDARIO ---------- */
  const calendario = (
    <section className="card-surface p-4 desk:p-5">
      <div className="mb-3 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setMese((m) => shiftMonth(m, -1))}
          aria-label="Mese precedente"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 text-center">
          <h2 className="text-sm font-semibold">{monthLabel(mese)}</h2>
          <p className="text-[11px] text-muted-foreground">
            {totaleMese > 0 ? `${eur(totaleMese)} in arrivo` : "Niente in arrivo"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMese((m) => shiftMonth(m, 1))}
          aria-label="Mese successivo"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
        {GIORNI.map((g, i) => (
          <span key={i} className="pb-1">
            {g}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {giorni.map((g, i) => {
          const delMese = g.startsWith(mese);
          const ev = perGiorno.get(g) ?? [];
          const sel = g === giornoSel;
          const totale = ev.reduce((a, e) => a + e.importo, 0);
          const scaduta = ev.some((e) => e.tipo === "scadenza" && e.prossima && e.data < oggi);
          // Più il giorno pesa, più la casella si colora (minimo visibile 12%).
          const intensita = ev.length ? 12 + Math.round((totale / maxGiorno) * 30) : 0;
          const weekend = i % 7 >= 5;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGiornoSel(sel ? null : g)}
              onDoubleClick={() => nuova(g)}
              title={ev.length ? `${ev.map((e) => e.nome).join(", ")} · ${eur(totale)}` : undefined}
              className={`relative flex h-14 flex-col items-center justify-start gap-0.5 rounded-xl pt-1 text-xs transition-colors desk:h-16 ${
                sel ? "ring-2 ring-primary" : ""
              } ${delMese ? "" : "opacity-30"} ${!ev.length && weekend ? "bg-surface-2/30" : ""} ${
                !ev.length ? "hover:bg-surface-2/60" : ""
              }`}
              style={
                ev.length
                  ? {
                      backgroundColor: `color-mix(in oklab, ${
                        scaduta ? "var(--danger)" : "var(--primary)"
                      } ${intensita}%, transparent)`,
                    }
                  : undefined
              }
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full ${
                  g === oggi ? "lime-fill font-semibold" : ""
                }`}
              >
                {fromISO(g).getDate()}
              </span>
              {ev.length > 0 && (
                <>
                  <span
                    className={`text-[10px] leading-none font-semibold ${scaduta ? "text-danger" : ""}`}
                  >
                    {eurBreve(totale)}
                  </span>
                  <span className="flex gap-0.5">
                    {ev.slice(0, 3).map((e) => (
                      <span
                        key={e.chiave}
                        className="h-1 w-1 rounded-full"
                        style={{ backgroundColor: categoria(e.categoria)?.colore ?? "#9AA6A0" }}
                      />
                    ))}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {/* Il giorno scelto: cosa c'è, oppure il modo di aggiungerci qualcosa. */}
      {giornoSel && (
        <div className="mt-4 border-t border-border pt-3">
          <div className="mb-1 flex items-center gap-2 px-2">
            <h3 className="text-sm font-semibold">{giornoEsteso(giornoSel)}</h3>
            <button
              type="button"
              onClick={() => nuova(giornoSel)}
              className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <Plus size={13} /> Aggiungi
            </button>
            <button
              type="button"
              onClick={() => setGiornoSel(null)}
              aria-label="Chiudi il giorno"
              className="rounded-lg p-1 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <X size={14} />
            </button>
          </div>
          {evGiorno.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">Niente in questo giorno.</p>
          ) : (
            <ul className="space-y-0.5">{evGiorno.map(riga)}</ul>
          )}
        </div>
      )}
    </section>
  );

  /* Linguette (telefono: tre viste; computer: le due accanto al calendario). */
  const linguette = (voci: ("arrivo" | "calendario" | "ricorrenti")[]) => (
    <div
      role="tablist"
      aria-label="Vista"
      className="flex gap-1 rounded-2xl bg-surface-2 p-1 text-xs"
    >
      {voci.map((v) => {
        const attiva = scheda === v;
        const Icon = v === "arrivo" ? List : v === "calendario" ? CalendarDays : Repeat;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={attiva}
            onClick={() => setScheda(v)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 ${
              attiva
                ? "bg-popover font-semibold text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            <Icon size={14} className={attiva ? "text-primary" : ""} />
            {v === "arrivo" ? "In arrivo" : v === "calendario" ? "Calendario" : "Ricorrenti"}
          </button>
        );
      })}
    </div>
  );

  /* Una riga di sintesi al posto dei riquadri. */
  const sintesi = (
    <p className="text-xs text-muted-foreground">
      Prossimi 30 giorni{" "}
      <span className="font-semibold text-foreground">{eur(prossimi.totale)}</span>
      {fondo > 0 && (
        <>
          {" · "}da accantonare{" "}
          <span className="font-semibold text-foreground">{eur(fondo)}/mese</span>
        </>
      )}
      {inRitardo.length > 0 && (
        <span className="text-danger">
          {" · "}
          {inRitardo.length === 1 ? "1 scaduta" : `${inRitardo.length} scadute`}
        </span>
      )}
    </p>
  );

  const pannelloDestro = scheda === "ricorrenti" ? listaRicorrenti : listaArrivo;
  // Su computer il calendario è sempre visibile: la linguetta "Calendario" non serve.

  return (
    <div className="space-y-4">
      {/* pr-12 sul telefono: in alto a destra c'è la bolla del profilo. */}
      <header className="flex items-start gap-3 pr-12 desk:pr-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">Scadenze</h1>
          {sintesi}
        </div>
        <button
          type="button"
          onClick={() => setNuovo({ tipo: "scadenza", data: null })}
          className="hidden items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-sm hover:border-primary hover:text-primary desk:flex"
        >
          <CalendarClock size={15} /> Scadenza
        </button>
        <button
          type="button"
          onClick={() => setNuovo({ tipo: "ricorrente", data: null })}
          className="hidden items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-sm hover:border-primary hover:text-primary desk:flex"
        >
          <Repeat size={15} /> Ricorrente
        </button>
      </header>

      {desk ? (
        <div className="grid items-start gap-5 desk:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {calendario}
          <section className="card-surface space-y-3 p-4 desk:p-5">
            {linguette(["arrivo", "ricorrenti"])}
            {pannelloDestro}
          </section>
        </div>
      ) : (
        <>
          {linguette(["arrivo", "calendario", "ricorrenti"])}
          {scheda === "calendario" ? (
            calendario
          ) : (
            <section className="card-surface p-3">{pannelloDestro}</section>
          )}
          {/* Sul telefono i pulsanti di aggiunta stanno in fondo: in alto c'è la bolla. */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNuovo({ tipo: "scadenza", data: null })}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 text-sm"
            >
              <CalendarClock size={15} /> Nuova scadenza
            </button>
            <button
              type="button"
              onClick={() => setNuovo({ tipo: "ricorrente", data: null })}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 text-sm"
            >
              <Repeat size={15} /> Nuova ricorrente
            </button>
          </div>
        </>
      )}

      <ScadenzaModal
        open={formAperto}
        onClose={() => setFormAperto(false)}
        edit={daModificare}
        dataIniziale={dataNuova}
        onTrasformata={setDaAprire}
        onDelete={(id) => {
          const s = lista.find((x) => x.id === id);
          setFormAperto(false);
          if (s) setDaEliminare({ tipo: "scadenza", id: s.id, nome: s.nome });
        }}
      />
      <PagaScadenzaModal scadenza={daPagare} onClose={() => setDaPagare(null)} />
      <AddExpenseModal
        open={nuovo !== null}
        onClose={() => setNuovo(null)}
        tipoIniziale={nuovo?.tipo ?? "spesa"}
        dataIniziale={nuovo?.data ?? null}
      />
      <EditRecurringModal
        open={ricDaModificare !== null}
        onClose={() => setRicDaModificare(null)}
        edit={ricDaModificare}
        onTrasformata={setDaAprire}
      />
      <AddExpenseModal
        open={txDaModificare !== null}
        onClose={() => setTxDaModificare(null)}
        edit={txDaModificare}
        onTrasformata={setDaAprire}
      />
      <ConfirmPopup
        open={!!daEliminare}
        onClose={() => setDaEliminare(null)}
        title={
          daEliminare?.tipo === "ricorrente"
            ? "Eliminare la spesa ricorrente?"
            : daEliminare?.tipo === "programmata"
              ? "Eliminare la spesa?"
              : "Eliminare la scadenza?"
        }
        description={
          daEliminare
            ? daEliminare.tipo === "programmata"
              ? `"${daEliminare.nome}" viene eliminata.`
              : `"${daEliminare.nome}" non comparirà più. Le spese già registrate restano nello Storico.`
            : undefined
        }
        confirmLabel="Elimina"
        onConfirm={() => {
          if (daEliminare) {
            if (daEliminare.tipo === "scadenza") deleteScadenza(daEliminare.id);
            else if (daEliminare.tipo === "ricorrente") deleteRecurring(daEliminare.id);
            else deleteTransaction(daEliminare.id);
            toast.success("Eliminata");
          }
          setDaEliminare(null);
        }}
      />
    </div>
  );
}
