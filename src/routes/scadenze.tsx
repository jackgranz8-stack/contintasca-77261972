import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pause,
  Pencil,
  PiggyBank,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { iconFor } from "@/lib/icons";
import {
  MONTHS,
  currentMonth,
  eur,
  formatDay,
  monthLabel,
  shiftMonth,
  todayISO,
} from "@/lib/format";
import { fromISO, toISO } from "@/lib/ricorrenze";
import { etichettaCadenza } from "@/lib/ricorrenze";
import {
  attive,
  etichettaDistanza,
  etichettaRipetizione,
  eventiTra,
  fondoMensile,
  prossimiEventi,
  raggruppaEventi,
  scadute,
  totaleEventi,
  type Evento,
  type TipoEvento,
} from "@/lib/scadenze";
import type { Recurring, Scadenza, Transaction } from "@/lib/types";
import type { Rif } from "@/lib/trasforma";
import { DESKTOP_QUERY, useIsDesktop } from "@/hooks/use-desktop";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmPopup } from "@/components/ConfirmPopup";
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

/** Etichetta e colori di ogni tipo, per i chip dei filtri e i badge delle righe. */
const TIPI: Record<TipoEvento, { etichetta: string; plurale: string }> = {
  scadenza: { etichetta: "Scadenza", plurale: "Scadenze" },
  ricorrente: { etichetta: "Ricorrente", plurale: "Ricorrenti" },
  programmata: { etichetta: "Spesa futura", plurale: "Spese future" },
};

/** Cosa sta per essere eliminato (una delle tre cose). */
type DaEliminare = { tipo: TipoEvento; id: string; nome: string };

/*
 * SEZIONE SCADENZE (per ora pensata per il computer)
 *
 * Raccoglie TUTTO ciò che deve ancora arrivare, in un posto solo:
 * - scadenze (bollo, assicurazione...): si segnano pagate a mano;
 * - spese ricorrenti: si registrano da sole alla data;
 * - spese programmate: spese inserite con una data futura.
 * Su computer Storico e Budget non le mostrano più; la Home tiene il suo
 * riepilogo del mese. Sul telefono, finché la sezione non è adattata, restano
 * dove erano.
 *
 * In alto tre riquadri; sotto il calendario del mese (un pallino del colore
 * della categoria per ogni cosa in arrivo) con l'elenco delle spese
 * ricorrenti, e a destra la lista raggruppata per periodo, filtrabile per
 * tipo. Clic su un giorno: lista di quel giorno; doppio clic: nuova scadenza.
 */
function ScadenzePage() {
  const { state, deleteScadenza, deleteRecurring, updateRecurring, deleteTransaction } = useApp();
  const oggi = todayISO();
  const lista = useMemo(() => attive(state), [state]);

  // Su computer c'è posto per calendario e lista insieme; sul telefono si
  // parte dalla lista, più leggibile su uno schermo stretto.
  const desk = useIsDesktop();
  const [vista, setVista] = useState<"mese" | "lista">(() =>
    typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches ? "mese" : "lista",
  );
  const [mese, setMese] = useState(currentMonth());
  const [giornoSel, setGiornoSel] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<TipoEvento | "tutto">("tutto");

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
  const passaFiltro = (e: Evento) => filtro === "tutto" || e.tipo === filtro;

  const prossimi = totaleEventi(state, 30, oggi);
  const fondo = fondoMensile(lista, oggi);
  const inRitardo = scadute(lista, oggi);

  const eventi = useMemo(() => prossimiEventi(state, oggi), [state, oggi]);
  const conteggi = useMemo(() => {
    const c: Record<TipoEvento, number> = { scadenza: 0, ricorrente: 0, programmata: 0 };
    for (const e of eventi) c[e.tipo]++;
    return c;
  }, [eventi]);
  const gruppi = raggruppaEventi(eventi.filter(passaFiltro), oggi);

  const giorni = useMemo(() => giorniCalendario(mese), [mese]);
  const evMese = useMemo(
    () => eventiTra(state, giorni[0] ?? oggi, giorni[41] ?? oggi, oggi),
    [state, giorni, oggi],
  );
  const perGiorno = useMemo(() => {
    const m = new Map<string, Evento[]>();
    for (const e of evMese) if (passaFiltro(e)) m.set(e.data, [...(m.get(e.data) ?? []), e]);
    return m;
    // passaFiltro dipende solo da "filtro".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evMese, filtro]);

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

  /* ---------- una riga della lista ---------- */
  const riga = (e: Evento) => {
    const c = categoria(e.categoria);
    const Icon = iconFor(c?.icona ?? "wallet");
    const colore = c?.colore ?? "#9AA6A0";
    const scaduta = e.tipo === "scadenza" && e.prossima && e.data < oggi;
    const dettaglio =
      e.tipo === "scadenza"
        ? `${e.prossima ? etichettaDistanza(e.data, oggi) : "ripetizione"} · ${etichettaRipetizione(e.scadenza?.ogniMesi ?? null)}`
        : e.tipo === "ricorrente" && e.ricorrente
          ? `${etichettaDistanza(e.data, oggi)} · ${etichettaCadenza(e.ricorrente).toLowerCase()} · si registra da sola`
          : `${etichettaDistanza(e.data, oggi)} · inserita con data futura`;
    return (
      <li
        key={e.chiave}
        onDoubleClick={() => modifica(e)}
        // Sul telefono non c'è il passaggio del mouse: un tocco apre la modifica.
        onClick={(ev) => {
          if (!desk && !(ev.target as HTMLElement).closest("button")) modifica(e);
        }}
        className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2/50"
      >
        <span
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${colore}22`, color: colore }}
        >
          <Icon size={16} />
          {e.tipo === "ricorrente" && (
            <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-popover text-primary ring-1 ring-border">
              <Repeat size={9} />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="truncate">{e.nome}</span>
            <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-px text-[10px] text-muted-foreground">
              {TIPI[e.tipo].etichetta}
            </span>
          </p>
          <p
            className={`truncate text-[11px] ${scaduta ? "text-danger" : "text-muted-foreground"}`}
          >
            {formatDay(e.data)} · {dettaglio}
          </p>
        </div>
        <span className="text-sm font-semibold whitespace-nowrap">{eur(e.importo)}</span>
        <div className="hidden items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 desk:flex">
          {e.ricorrente && (
            <button
              type="button"
              onClick={() => e.ricorrente && updateRecurring(e.ricorrente.id, { attiva: false })}
              title="Metti in pausa"
              aria-label={`Metti in pausa ${e.nome}`}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <Pause size={14} />
            </button>
          )}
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
            className={`w-[62px] rounded-lg py-1 text-xs font-medium whitespace-nowrap ${
              scaduta ? "lime-fill" : "border border-border hover:border-primary hover:text-primary"
            }`}
          >
            Pagata
          </button>
        ) : (
          <span className="hidden w-[62px] desk:block" aria-hidden />
        )}
      </li>
    );
  };

  /* ---------- blocchi ---------- */
  const riquadri = (
    <div className="grid grid-cols-2 gap-3 desk:grid-cols-3 desk:gap-4">
      <div className="card-surface p-4 desk:p-5">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock size={14} /> Prossimi 30 giorni
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">{eur(prossimi.totale)}</p>
        <p className="text-[11px] text-muted-foreground">
          {prossimi.numero === 0
            ? "Niente in arrivo"
            : `${prossimi.numero} ${prossimi.numero === 1 ? "spesa" : "spese"} fra scadenze, ricorrenti e spese future`}
        </p>
      </div>
      <div className="card-surface p-4 desk:p-5">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <PiggyBank size={14} /> Fondo scadenze
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">
          {eur(fondo)}
          <span className="text-sm font-normal text-muted-foreground">/mese</span>
        </p>
        <p className="text-[11px] text-muted-foreground">
          da mettere da parte per le scadenze dei prossimi 12 mesi
        </p>
      </div>
      <div
        className="card-surface col-span-2 p-4 desk:col-span-1 desk:p-5"
        style={
          inRitardo.length
            ? { borderColor: "color-mix(in oklab, var(--danger) 45%, transparent)" }
            : undefined
        }
      >
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <AlertTriangle size={14} /> Scadute
        </p>
        <p
          className={`mt-1 text-2xl font-semibold tracking-tight ${inRitardo.length ? "text-danger" : ""}`}
        >
          {inRitardo.length}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          {inRitardo.length === 0
            ? "Tutto in regola"
            : inRitardo
                .slice(0, 2)
                .map((s) => `${s.nome} · ${eur(s.importo)}`)
                .join(", ")}
        </p>
      </div>
    </div>
  );

  const filtri = (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 desk:flex-wrap desk:overflow-visible">
      {(["tutto", "scadenza", "ricorrente", "programmata"] as const).map((t) => {
        const attivo = filtro === t;
        const n = t === "tutto" ? eventi.length : conteggi[t];
        return (
          <button
            key={t}
            type="button"
            onClick={() => setFiltro(t)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs ${
              attivo
                ? "border-primary bg-surface-2 text-foreground"
                : "border-border text-muted-foreground"
            }`}
          >
            {t === "tutto" ? "Tutto" : TIPI[t].plurale}{" "}
            <span className="text-muted-foreground">{n}</span>
          </button>
        );
      })}
    </div>
  );

  const calendario = (
    <section className="card-surface p-5">
      <div className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMese((m) => shiftMonth(m, -1))}
          aria-label="Mese precedente"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <ChevronLeft size={18} />
        </button>
        <h2 className="flex-1 text-center text-sm font-semibold">{monthLabel(mese)}</h2>
        {mese !== currentMonth() && (
          <button
            type="button"
            onClick={() => setMese(currentMonth())}
            className="rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            Oggi
          </button>
        )}
        <button
          type="button"
          onClick={() => setMese((m) => shiftMonth(m, 1))}
          aria-label="Mese successivo"
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {GIORNI.map((g, i) => (
          <span key={i} className="pb-1">
            {g}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {giorni.map((g) => {
          const delMese = g.startsWith(mese);
          const ev = perGiorno.get(g) ?? [];
          const sel = g === giornoSel;
          const totale = ev.reduce((a, e) => a + e.importo, 0);
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGiornoSel(sel ? null : g)}
              onDoubleClick={() => nuova(g)}
              title={
                ev.length
                  ? `${ev.map((e) => e.nome).join(", ")} · ${eur(totale)}`
                  : "Doppio clic: nuova scadenza in questo giorno"
              }
              className={`flex h-14 flex-col items-center justify-start gap-1 rounded-xl pt-1.5 text-xs transition-colors ${
                sel
                  ? "bg-[var(--nav-pill)] ring-1 ring-primary"
                  : ev.length
                    ? "bg-surface-2/50 hover:bg-surface-2"
                    : "hover:bg-surface-2/60"
              } ${delMese ? "" : "opacity-35"}`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full ${
                  g === oggi ? "lime-fill font-semibold" : ""
                }`}
              >
                {fromISO(g).getDate()}
              </span>
              {ev.length > 0 && (
                <span className="flex items-center gap-0.5">
                  {ev.slice(0, 3).map((e) => (
                    <span
                      key={e.chiave}
                      className={`h-1.5 w-1.5 rounded-full ${e.tipo === "ricorrente" ? "opacity-60" : ""}`}
                      style={{ backgroundColor: categoria(e.categoria)?.colore ?? "#9AA6A0" }}
                    />
                  ))}
                  {ev.length > 3 && (
                    <span className="text-[9px] leading-none text-muted-foreground">
                      +{ev.length - 3}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        {desk
          ? "Clic su un giorno per vederne le spese · doppio clic per aggiungere una scadenza"
          : "Tocca un giorno per vederne le spese"}
      </p>
    </section>
  );

  /* Tutte le regole ricorrenti, anche quelle in pausa: qui si gestiscono. */
  const ricorrenti = (
    <section className="card-surface p-5">
      <div className="mb-2 flex items-center gap-2">
        <Repeat size={15} className="text-primary" />
        <h2 className="text-sm font-semibold">Spese ricorrenti</h2>
        <span className="text-xs text-muted-foreground">{state.ricorrenti.length}</span>
        <button
          type="button"
          onClick={() => setNuovo({ tipo: "ricorrente", data: null })}
          className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <Plus size={13} /> Aggiungi
        </button>
      </div>
      {state.ricorrenti.length === 0 ? (
        <p className="py-3 text-xs text-muted-foreground">
          Affitto, bollette, abbonamenti: impostale una volta e si registrano da sole.
        </p>
      ) : (
        <ul className="space-y-0.5">
          {state.ricorrenti.map((r) => {
            const c = categoria(r.categoria);
            const Icon = iconFor(c?.icona ?? "wallet");
            const colore = c?.colore ?? "#9AA6A0";
            return (
              <li
                key={r.id}
                onDoubleClick={() => setRicDaModificare(r)}
                className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/50"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${r.attiva ? "" : "opacity-50"}`}
                  style={{ backgroundColor: `${colore}22`, color: colore }}
                >
                  <Icon size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm ${r.attiva ? "" : "text-muted-foreground"}`}>
                    {r.nome}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {etichettaCadenza(r)}
                    {r.cadenza === "mesi" ? ` il ${r.giorno}` : ""}
                    {r.fine ? ` · fino al ${formatDay(r.fine)}` : ""}
                    {r.attiva ? "" : " · in pausa"}
                  </p>
                </div>
                <span className="text-sm font-semibold whitespace-nowrap">{eur(r.importo)}</span>
                <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => updateRecurring(r.id, { attiva: !r.attiva })}
                    title={r.attiva ? "Metti in pausa" : "Riattiva"}
                    aria-label={r.attiva ? `Metti in pausa ${r.nome}` : `Riattiva ${r.nome}`}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                  >
                    {r.attiva ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRicDaModificare(r)}
                    title="Modifica"
                    aria-label={`Modifica ${r.nome}`}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDaEliminare({ tipo: "ricorrente", id: r.id, nome: r.nome })}
                    title="Elimina"
                    aria-label={`Elimina ${r.nome}`}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-danger/15 hover:text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const evGiorno = giornoSel ? (perGiorno.get(giornoSel) ?? []) : [];

  const elenco = (
    <section className="card-surface p-5">
      {giornoSel ? (
        <>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-semibold">In arrivo il {giornoEsteso(giornoSel)}</h2>
            <button
              type="button"
              onClick={() => setGiornoSel(null)}
              className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <X size={12} /> Mostra tutto
            </button>
          </div>
          {evGiorno.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-muted-foreground">Niente in questo giorno.</p>
              <button
                type="button"
                onClick={() => nuova(giornoSel)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs hover:border-primary hover:text-primary"
              >
                <Plus size={14} /> Scadenza il {giornoEsteso(giornoSel)}
              </button>
            </div>
          ) : (
            <ul className="space-y-0.5">{evGiorno.map(riga)}</ul>
          )}
        </>
      ) : eventi.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarClock}
          title="Niente in arrivo"
          description="Bollo, assicurazione, IMU, affitto, abbonamenti: inseriscili una volta e qui vedi sempre cosa sta per arrivare e quanto mettere da parte."
          actionLabel="Aggiungi una scadenza"
          onAction={() => nuova()}
        />
      ) : gruppi.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Nessuna voce di questo tipo.
        </p>
      ) : (
        <div className="space-y-4">
          {gruppi.map((g) => (
            <div key={g.chiave}>
              <h3
                className={`mb-1 px-2 text-[11px] font-medium tracking-wide uppercase ${
                  g.chiave === "scadute" ? "text-danger" : "text-muted-foreground"
                }`}
              >
                {g.titolo} · {eur(g.voci.reduce((a, e) => a + e.importo, 0))}
              </h3>
              <ul className="space-y-0.5">{g.voci.map(riga)}</ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      {/* pr-12 sul telefono: in alto a destra c'è la bolla del profilo. */}
      <header className="flex flex-wrap items-center gap-3 pr-12 desk:pr-0">
        <div className="basis-full desk:basis-auto">
          <h1 className="text-2xl font-semibold tracking-tight">Scadenze</h1>
          <p className="text-xs text-muted-foreground">
            Scadenze, spese ricorrenti e spese future: tutto ciò che deve ancora arrivare.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Vista"
          className="flex overflow-hidden rounded-xl border border-border text-xs desk:ml-auto"
        >
          {(["mese", "lista"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={vista === v}
              onClick={() => setVista(v)}
              className={`px-3.5 py-2 ${
                vista === v
                  ? "bg-[var(--nav-pill)] font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {v === "mese" ? "Mese" : "Lista"}
            </button>
          ))}
        </div>
        {(["scadenza", "ricorrente"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setNuovo({ tipo: t, data: null })}
            className="flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-sm hover:border-primary hover:text-primary"
          >
            {t === "scadenza" ? <CalendarClock size={15} /> : <Repeat size={15} />}
            {t === "scadenza" ? "Scadenza" : "Ricorrente"}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setNuovo({ tipo: "spesa", data: null })}
          aria-label="Nuova spesa"
          title="Nuova spesa (poi scegli: spesa, ricorrente o scadenza)"
          className="lime-fill hidden h-9 w-9 items-center justify-center rounded-xl desk:flex"
        >
          <Plus size={20} strokeWidth={2.6} />
        </button>
      </header>

      {riquadri}
      {filtri}

      {!desk ? (
        /* Telefono: una colonna, prima ciò che si cerca più spesso. */
        <div className="space-y-4">
          {vista === "mese" && calendario}
          {elenco}
          {ricorrenti}
        </div>
      ) : vista === "mese" ? (
        <div className="grid items-start gap-5 desk:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="space-y-5">
            {calendario}
            {ricorrenti}
          </div>
          {elenco}
        </div>
      ) : (
        <div className="grid items-start gap-5 desk:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {elenco}
          {ricorrenti}
        </div>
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
