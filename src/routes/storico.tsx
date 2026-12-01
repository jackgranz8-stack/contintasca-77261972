import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ListFilter,
  SearchX,
  Calendar,
  ChevronDown,
  Copy,
  FileSpreadsheet,
  Pencil,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { sum, txInMonth, useApp } from "@/lib/store";
import { prossimePreviste, sommaPreviste, txRealizzate } from "@/lib/previsioni";
import { SwipeToDelete } from "@/components/SwipeToDelete";

import {
  eur,
  formatDay,
  lastMonths,
  monthLabel,
  monthChipLabel,
  monthKey,
  todayISO,
} from "@/lib/format";
import { iconFor } from "@/lib/icons";
import { TrendBars } from "@/components/TrendBars";
import { exportTransactions } from "@/lib/excel";
import { AddExpenseModal } from "@/components/AddExpenseModal";
import { ConfirmPopup } from "@/components/ConfirmPopup";
import { EditRecurringModal } from "@/components/EditRecurringModal";
import { EmptyState } from "@/components/EmptyState";
import { RicercaStorico } from "@/components/RicercaStorico";
import { ChiediSpese } from "@/components/ChiediSpese";
import { contieneTesto } from "@/lib/descrizioni";
import type { Recurring, Transaction } from "@/lib/types";
import { useIsDesktop } from "@/hooks/use-desktop";

/** Colonne per cui si può ordinare la tabella dello storico (solo computer). */
type ColonnaOrdine = "data" | "nota" | "categoria" | "importo";

export const Route = createFileRoute("/storico")({
  head: () => ({
    meta: [
      { title: "Storico spese — Conti in Tasca" },
      {
        name: "description",
        content:
          "Filtra le tue spese per mese e categoria, controlla i totali ed esporta tutto in Excel.",
      },
      { property: "og:title", content: "Storico spese — Conti in Tasca" },
      {
        property: "og:description",
        content: "Filtra le spese per mese e categoria ed esportale in Excel.",
      },
    ],
  }),
  component: StoricoPage,
});

function chipClass(active: boolean) {
  return `shrink-0 rounded-full border px-3.5 py-2 text-xs ${
    active ? "border-primary text-primary" : "border-border text-muted-foreground"
  }`;
}

function StoricoPage() {
  const { state, deleteTransaction, deleteRecurring } = useApp();
  const [meseSel, setMeseSel] = useState<Set<string>>(() => new Set([monthKey(new Date())]));
  const [catSel, setCatSel] = useState<Set<string>>(new Set());
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  const [confermaExport, setConfermaExport] = useState(false);
  const [periodoAperto, setPeriodoAperto] = useState(false);
  const [periodoRange, setPeriodoRange] = useState<{ da: string; a: string } | null>(null);
  // Un mese fa, in ora locale (toISOString darebbe il giorno prima fra
  // mezzanotte e l'1 di notte).
  const [periodoDa, setPeriodoDa] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [periodoA, setPeriodoA] = useState(() => todayISO());
  const [periodoPop, setPeriodoPop] = useState(false);

  const [daModificare, setDaModificare] = useState<Transaction | null>(null);
  const [daDuplicare, setDaDuplicare] = useState<Pick<
    Transaction,
    "importo" | "categoria" | "nota"
  > | null>(null);
  const [ricerca, setRicerca] = useState("");
  // Schermata di ricerca a tutto schermo (vedi components/RicercaStorico).
  const [ricercaAperta, setRicercaAperta] = useState(false);
  const chiudiRicerca = useCallback(() => setRicercaAperta(false), []);
  const [chiediAperto, setChiediAperto] = useState(false);
  const [prossimeAperte, setProssimeAperte] = useState(false);
  const [ricDaModificare, setRicDaModificare] = useState<Recurring | null>(null);
  const [ricDaEliminare, setRicDaEliminare] = useState<string | null>(null);

  // Solo computer: tabella ordinabile e ricerca che filtra mentre si scrive.
  const desk = useIsDesktop();
  const [ordine, setOrdine] = useState<{ col: ColonnaOrdine; dir: "asc" | "desc" }>({
    col: "data",
    dir: "desc",
  });
  const ricercaDeskRef = useRef<HTMLInputElement | null>(null);

  // "/" porta il cursore nella ricerca, come in Gmail e GitHub.
  useEffect(() => {
    if (!desk) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector("[data-overlay]")) return;
      e.preventDefault();
      ricercaDeskRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [desk]);

  // Chip sempre visibili: solo gli ultimi 12 mesi, dal più recente al meno
  // recente, per non allungarsi all'infinito con l'uso nel tempo. Per periodi
  // più lontani o precisi al giorno c'è il selettore "Periodo" sotto.
  const mesiDisponibili = useMemo(() => [...lastMonths(12)].reverse(), []);

  const applicaPeriodo = () => {
    const [da, a] = periodoDa <= periodoA ? [periodoDa, periodoA] : [periodoA, periodoDa];
    setPeriodoRange({ da, a });
    setMeseSel(new Set());
    setPeriodoPop(true);
    window.setTimeout(() => setPeriodoPop(false), 160);
  };

  const mesiGrafico = useMemo(() => lastMonths(6), []);
  const oggi = todayISO();

  // Guarda al futuro, quindi NON segue i filtri per mese (pensati per il
  // passato): mostra sempre tutto quello che sta per uscire, da qualsiasi mese.
  const prossime = useMemo(() => prossimePreviste(state, oggi), [state, oggi]);
  const prossimeTotale = sommaPreviste(prossime);

  const toggleMese = (m: string) => {
    setPeriodoRange(null);
    setMeseSel((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });
  };

  const toggleCat = (id: string) =>
    setCatSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // La lista principale mostra solo le spese GIÀ realizzate: quelle con data
  // futura vivono nella sezione "Prossime spese" qui sopra, altrimenti
  // comparirebbero due volte e falserebbero i totali del periodo.
  const realizzate = txRealizzate(state.transazioni, oggi);
  const base = periodoRange
    ? realizzate.filter((t) => t.data >= periodoRange.da && t.data <= periodoRange.a)
    : meseSel.size === 0
      ? realizzate
      : realizzate.filter((t) => meseSel.has(monthKey(t.data)));
  const q = ricerca.trim();
  // Stesso confronto dei suggerimenti: "contiene", senza maiuscole né
  // accenti. Chi cerca "cafe" trova anche "Caffè al bar".
  const passaRicerca = (t: Transaction) => contieneTesto(t.nota, q);

  // Un filtro è "attivo" se restringe qualcosa: solo così ha senso proporre
  // di azzerarlo. Con nessun filtro attivo il pulsante prometterebbe una
  // soluzione che non cambia nulla.
  const filtriAttivi = q !== "" || catSel.size > 0 || periodoRange !== null || meseSel.size > 0;

  const azzeraFiltri = () => {
    setRicerca("");
    setCatSel(new Set());
    setMeseSel(new Set());
    setPeriodoRange(null);
  };
  const scoped = catSel.size === 0 ? base : base.filter((t) => catSel.has(t.categoria));
  const filtrate = scoped.filter(passaRicerca).sort((a, b) => (a.data < b.data ? 1 : -1));
  const meseArr = [...meseSel].sort();
  const catArr = [...catSel];
  const meseLabel = periodoRange
    ? `dal ${formatDay(periodoRange.da)} al ${formatDay(periodoRange.a)}`
    : meseSel.size === 0
      ? "di tutti i mesi"
      : meseSel.size === 1
        ? monthLabel(meseArr[0] ?? "")
        : `di ${meseSel.size} mesi selezionati`;
  const catLabel =
    catSel.size === 0
      ? ""
      : catSel.size === 1
        ? ` · ${state.categorie.find((c) => c.id === catArr[0])?.nome ?? ""}`
        : ` · ${catSel.size} categorie selezionate`;

  const esporta = () => {
    const nomeMese = periodoRange
      ? `${periodoRange.da}_${periodoRange.a}`
      : meseSel.size === 0
        ? "tutto"
        : meseSel.size === 1
          ? meseArr[0]
          : "multi-mese";
    const nomeCat = catSel.size === 1 ? "-" + catArr[0] : catSel.size > 1 ? "-multi-categoria" : "";
    const n = exportTransactions(filtrate, state.categorie, `spese-${nomeMese}${nomeCat}.xlsx`);
    toast.success(`${n} transazioni esportate`);
  };

  const nomeCategoria = (id: string) => state.categorie.find((c) => c.id === id)?.nome ?? "";
  const ordinate = !desk
    ? filtrate
    : [...filtrate].sort((a, b) => {
        let diff = 0;
        if (ordine.col === "importo") diff = a.importo - b.importo;
        else if (ordine.col === "nota")
          diff = (a.nota || nomeCategoria(a.categoria)).localeCompare(
            b.nota || nomeCategoria(b.categoria),
            "it",
            { sensitivity: "base" },
          );
        else if (ordine.col === "categoria")
          diff = nomeCategoria(a.categoria).localeCompare(nomeCategoria(b.categoria), "it", {
            sensitivity: "base",
          });
        else diff = a.data < b.data ? -1 : a.data > b.data ? 1 : 0;
        if (ordine.dir === "desc") diff = -diff;
        // A parità (stesso importo, stessa categoria...) la più recente prima.
        if (diff === 0) diff = a.data < b.data ? 1 : a.data > b.data ? -1 : 0;
        return diff;
      });

  const intestazionePagina = (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Storico</h1>
        {/* Domande libere sulle spese (components/ChiediSpese). */}
        <button
          type="button"
          onClick={() => setChiediAperto(true)}
          className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium"
        >
          <Sparkles size={14} className="text-primary" />
          Chiedi
        </button>
      </div>

      <ChiediSpese open={chiediAperto} onClose={() => setChiediAperto(false)} />
    </>
  );
  const filtri = (
    <>
      {/* Filtri rapidi: mese e categoria, selezionabili insieme per filtri personalizzati */}
      <div className="space-y-2">
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 desk:flex-wrap desk:overflow-visible">
          <button
            onClick={() => setPeriodoAperto((v) => !v)}
            className={`flex shrink-0 items-center gap-1 rounded-full border px-3.5 py-2 text-xs ${
              periodoAperto || periodoRange
                ? "border-primary text-primary"
                : "border-border text-muted-foreground"
            }`}
          >
            <Calendar size={13} /> Periodo
          </button>
          {mesiDisponibili.map((m) => (
            <button key={m} onClick={() => toggleMese(m)} className={chipClass(meseSel.has(m))}>
              {monthChipLabel(m)}
            </button>
          ))}
        </div>

        {/* Periodo personalizzato: raggiunge qualsiasi giorno, anche lontano nel
            tempo, con i selettori nativi giorno/mese/anno (rendono bene sia su
            iPhone che su Android, ognuno con la propria interfaccia di sistema). */}
        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${
            periodoAperto ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            <div
              className={`card-surface mt-1 flex flex-wrap items-center gap-2 p-3 transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                periodoPop ? "scale-x-[1.035] scale-y-[0.88]" : "scale-100"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="date"
                  value={periodoDa}
                  onChange={(e) => setPeriodoDa(e.target.value)}
                  aria-label="Da"
                  className="native-select min-w-0 flex-1 text-xs"
                />
                <span className="shrink-0 text-xs text-muted-foreground">–</span>
                <input
                  type="date"
                  value={periodoA}
                  onChange={(e) => setPeriodoA(e.target.value)}
                  aria-label="A"
                  className="native-select min-w-0 flex-1 text-xs"
                />
              </div>
              <button
                onClick={applicaPeriodo}
                className="lime-fill shrink-0 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Applica
              </button>
            </div>
          </div>
        </div>

        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 desk:flex-wrap desk:overflow-visible">
          <button onClick={() => setCatSel(new Set())} className={chipClass(catSel.size === 0)}>
            Tutte le categorie
          </button>
          {state.categorie.map((c) => {
            const attiva = catSel.has(c.id);
            return (
              <button
                key={c.id}
                onClick={() => toggleCat(c.id)}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs ${
                  attiva ? "font-medium" : "border-border text-muted-foreground"
                }`}
                style={
                  attiva
                    ? { borderColor: c.colore, color: c.colore, backgroundColor: `${c.colore}15` }
                    : undefined
                }
              >
                {c.nome}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
  const grafico = (
    <>
      {/* Grafico a barre: seleziona/deseleziona un mese toccando una barra.
          Segue gli stessi filtri della lista (ricerca e categorie): con
          "benzina" cercata, ogni barra mostra solo la benzina di quel mese.
          Il periodo invece non si applica: il grafico È già diviso per mese,
          e togliere i mesi non selezionati impedirebbe di confrontarli.
          Con filtro categoria attivo, ogni barra si colora in proporzione
          al colore di ciascuna categoria filtrata; senza filtro resta verde. */}
      <section className="card-surface p-5">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold">Andamento nel tempo</h2>
          {(q || catSel.size > 0) && (
            <span className="truncate text-[11px] text-muted-foreground">
              {q ? `Solo “${q}”` : "Solo le categorie scelte"}
            </span>
          )}
        </div>
        <TrendBars
          data={mesiGrafico.map((m) => {
            const txMese = txRealizzate(txInMonth(state.transazioni, m), oggi).filter(passaRicerca);
            if (catSel.size === 0) {
              return { key: m, value: sum(txMese) };
            }
            const categorieSelezionate = state.categorie.filter((c) => catSel.has(c.id));
            const segments = categorieSelezionate
              .map((c) => ({
                color: c.colore,
                value: sum(txMese.filter((t) => t.categoria === c.id)),
              }))
              .filter((s) => s.value > 0);
            return {
              key: m,
              value: sum(txMese.filter((t) => catSel.has(t.categoria))),
              segments,
            };
          })}
          selected={meseArr}
          onSelect={toggleMese}
        />
      </section>
    </>
  );
  const totale = (
    <>
      <section className="card-hero p-5">
        <p className="text-xs text-muted-foreground">
          Totale {meseLabel}
          {catLabel}
        </p>
        <p className="mt-1 text-3xl font-semibold tracking-tight">{eur(sum(filtrate))}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {filtrate.length} {filtrate.length === 1 ? "transazione" : "transazioni"}
        </p>
      </section>
    </>
  );
  const esportaBtn = (
    <>
      {/* Al posto del donut: una nuvola sottile per l'export, con conferma prima di esportare */}
      <div className="flex justify-start">
        <button
          onClick={() => setConfermaExport(true)}
          disabled={filtrate.length === 0}
          className="flex items-center gap-1.5 chip bg-surface text-muted-foreground disabled:opacity-40"
        >
          <FileSpreadsheet size={13} className="text-primary" />
          Esporta in Excel
        </button>
      </div>
    </>
  );
  const prossimeBox = (
    <>
      {/* Prossime spese: sezione a parte, collassabile, sopra la lista. Unisce
          le spese inserite con data futura e le ricorrenti che non sono ancora
          scattate questo mese (queste ultime non esistono nei dati finché non
          scattano: sono una proiezione, vedi lib/previsioni.ts). */}
      {prossime.length > 0 && (
        <section className="card-surface overflow-hidden">
          <button
            onClick={() => setProssimeAperte((v) => !v)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
            aria-expanded={prossimeAperte}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <CalendarClock size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Prossime spese ({prossime.length})</span>
              <span className="block text-[11px] text-muted-foreground">
                {eur(prossimeTotale)} in arrivo · non ancora conteggiate
              </span>
            </span>
            <ChevronDown
              size={16}
              className={`shrink-0 text-muted-foreground transition-transform duration-300 ${
                prossimeAperte ? "rotate-180" : ""
              }`}
            />
          </button>
          <div
            className={`grid transition-[grid-template-rows] duration-300 ease-out ${
              prossimeAperte ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
          >
            <div className="overflow-hidden">
              <ul className="space-y-2 px-4 pb-4 desk:pt-2">
                {prossime.map((p) => {
                  const c = state.categorie.find((x) => x.id === p.categoria);
                  const Icon = iconFor(c?.icona ?? "wallet");
                  const ricorrente = p.fonte === "ricorrente";
                  return (
                    <li key={p.id}>
                      <SwipeToDelete
                        id={p.id}
                        openId={openSwipeId}
                        onOpenChange={setOpenSwipeId}
                        className="rounded-xl border border-dashed border-border bg-surface/50"
                        label={
                          ricorrente
                            ? `Elimina la ricorrenza ${p.nota}`
                            : `Elimina ${p.nota || c?.nome || "spesa prevista"}`
                        }
                        onDelete={() => {
                          // Due cose diverse: una spesa prevista inserita a mano
                          // è una transazione singola; una ricorrente è la regola
                          // che le genera tutte. Eliminarle non ha lo stesso peso,
                          // quindi si chiede conferma con parole diverse.
                          if (ricorrente) setRicDaEliminare(p.ricorrenteId ?? null);
                          else setDaEliminare(p.id);
                        }}
                      >
                        <div className="flex items-center gap-3 px-3 py-2.5">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: `${c?.colore ?? "#9AA6A0"}18`,
                              color: c?.colore ?? "#9AA6A0",
                            }}
                          >
                            <Icon size={14} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                              <span className="truncate">{p.nota || (c?.nome ?? "Spesa")}</span>
                              {ricorrente && (
                                <span
                                  title="Spesa ricorrente non ancora scattata"
                                  aria-label="Spesa ricorrente non ancora scattata"
                                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                                >
                                  <Repeat size={10} />
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatDay(p.data)} · {c?.nome ?? "Categoria eliminata"}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-muted-foreground">
                            {eur(p.importo)}
                          </span>
                          <button
                            onClick={() => {
                              if (ricorrente) {
                                const r = state.ricorrenti.find((x) => x.id === p.ricorrenteId);
                                if (r) setRicDaModificare(r);
                                return;
                              }
                              // Le previste manuali SONO transazioni vere (con data
                              // futura): si modificano con lo stesso foglio delle altre.
                              const t = state.transazioni.find((x) => x.id === p.id);
                              if (t) setDaModificare(t);
                            }}
                            className="p-1.5 text-muted-foreground"
                            aria-label={ricorrente ? "Modifica ricorrenza" : "Modifica"}
                          >
                            <Pencil size={16} />
                          </button>
                        </div>
                      </SwipeToDelete>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>
      )}
    </>
  );
  const finestre = (
    <>
      <AddExpenseModal
        open={daModificare !== null}
        edit={daModificare}
        onClose={() => setDaModificare(null)}
      />

      <AddExpenseModal
        open={daDuplicare !== null}
        preset={daDuplicare}
        onClose={() => setDaDuplicare(null)}
      />

      <ConfirmPopup
        open={confermaExport}
        onClose={() => setConfermaExport(false)}
        title="Esportare questo filtro in Excel?"
        description="Verranno esportate solo le transazioni che rispettano i filtri attualmente selezionati."
        confirmLabel="Esporta"
        onConfirm={() => {
          setConfermaExport(false);
          esporta();
        }}
      />

      <EditRecurringModal
        open={ricDaModificare !== null}
        edit={ricDaModificare}
        onClose={() => setRicDaModificare(null)}
      />

      {/* Eliminare una ricorrente non è come eliminare una spesa: si cancella la
          regola che la genera, quindi sparisce anche da tutti i mesi a venire.
          Va detto chiaramente, altrimenti sembra di stare togliendo solo la
          voce di questo mese. */}
      <ConfirmPopup
        open={ricDaEliminare !== null}
        onClose={() => setRicDaEliminare(null)}
        title="Eliminare la spesa ricorrente?"
        description="Non verrà più registrata in automatico nei prossimi mesi. Le spese già registrate in passato restano nello storico."
        confirmLabel="Elimina"
        onConfirm={() => {
          if (!ricDaEliminare) return;
          deleteRecurring(ricDaEliminare);
          setRicDaEliminare(null);
          toast.success("Spesa ricorrente eliminata");
        }}
      />

      <ConfirmPopup
        open={daEliminare !== null}
        onClose={() => setDaEliminare(null)}
        title="Eliminare la transazione?"
        description="L'operazione non è annullabile."
        confirmLabel="Elimina"
        onConfirm={() => {
          if (!daEliminare) return;
          deleteTransaction(daEliminare);
          setDaEliminare(null);
          toast.success("Transazione eliminata");
        }}
      />
    </>
  );

  /*
   * VERSIONE DA COMPUTER
   * Stessi dati e stessi filtri del telefono, ma la lista diventa una tabella
   * ordinabile (clic sull'intestazione di colonna), la ricerca filtra mentre
   * scrivi e i riquadri di riepilogo stanno in una colonna a destra.
   * Doppio clic su una riga = modifica.
   */
  const intestazione = (col: ColonnaOrdine, etichetta: string, classe = "") => {
    const attiva = ordine.col === col;
    return (
      <th
        scope="col"
        aria-sort={attiva ? (ordine.dir === "asc" ? "ascending" : "descending") : "none"}
        className={`px-3 py-3 font-medium ${classe}`}
      >
        <button
          type="button"
          onClick={() =>
            setOrdine((o) =>
              o.col === col
                ? { col, dir: o.dir === "asc" ? "desc" : "asc" }
                : { col, dir: col === "data" || col === "importo" ? "desc" : "asc" },
            )
          }
          className={`inline-flex items-center gap-1 hover:text-foreground ${
            attiva ? "text-foreground" : ""
          } ${classe.includes("text-right") ? "flex-row-reverse" : ""}`}
        >
          {etichetta}
          {attiva && (ordine.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </th>
    );
  };

  const tabella = (
    <section className="card-surface overflow-hidden">
      {ordinate.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={q ? SearchX : ListFilter}
            title={q ? "Nessun risultato" : "Nessuna spesa in questo periodo"}
            description={
              q
                ? `Nessuna spesa corrisponde a "${q}". Prova con un altro termine o cambia periodo.`
                : "Prova ad allargare i filtri: un altro mese, oppure tutte le categorie."
            }
            {...(filtriAttivi ? { actionLabel: "Azzera i filtri", onAction: azzeraFiltri } : {})}
          />
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-[11px] tracking-wide text-muted-foreground uppercase">
            <tr>
              {intestazione("data", "Data", "w-[120px] pl-5")}
              {intestazione("nota", "Descrizione")}
              {intestazione("categoria", "Categoria", "w-[200px]")}
              {intestazione("importo", "Importo", "w-[130px] text-right")}
              <th scope="col" className="w-[120px] pr-5">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {ordinate.map((t) => {
              const c = state.categorie.find((x) => x.id === t.categoria);
              const colore = c?.colore ?? "#9AA6A0";
              return (
                <tr
                  key={t.id}
                  onDoubleClick={() => setDaModificare(t)}
                  className="group border-b border-border/60 last:border-0 hover:bg-surface-2/50"
                >
                  <td className="py-2.5 pr-3 pl-5 whitespace-nowrap text-muted-foreground">
                    {formatDay(t.data)}
                  </td>
                  <td className="max-w-0 px-3 py-2.5">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate">{t.nota || (c?.nome ?? "Spesa")}</span>
                      {t.ricorrenteId && (
                        <span
                          title="Generata da una spesa ricorrente"
                          aria-label="Generata da una spesa ricorrente"
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                        >
                          <Repeat size={10} />
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: colore }}
                      />
                      <span className="truncate">{c?.nome ?? "Categoria eliminata"}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    {eur(t.importo)}
                  </td>
                  <td className="py-1.5 pr-4 pl-2">
                    <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() =>
                          setDaDuplicare({
                            importo: t.importo,
                            categoria: t.categoria,
                            nota: t.nota,
                          })
                        }
                        title="Duplica"
                        aria-label="Duplica"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDaModificare(t)}
                        title="Modifica"
                        aria-label="Modifica"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDaEliminare(t.id)}
                        title="Elimina"
                        aria-label="Elimina"
                        className="rounded-lg p-1.5 text-muted-foreground hover:bg-danger/15 hover:text-danger"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-border bg-surface-2/40 text-xs text-muted-foreground">
            <tr>
              <td colSpan={3} className="py-3 pl-5">
                {ordinate.length} {ordinate.length === 1 ? "transazione" : "transazioni"}
              </td>
              <td className="px-3 py-3 text-right text-sm font-semibold whitespace-nowrap text-foreground">
                {eur(sum(ordinate))}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );

  const ricercaDesk = (
    <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-2.5 focus-within:border-primary">
      <Search size={16} className="shrink-0 text-muted-foreground" />
      <input
        ref={ricercaDeskRef}
        value={ricerca}
        onChange={(e) => setRicerca(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setRicerca("");
            e.currentTarget.blur();
          }
        }}
        placeholder="Cerca nella descrizione"
        aria-label="Cerca nella descrizione"
        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      {q ? (
        <button
          type="button"
          onClick={() => setRicerca("")}
          aria-label="Cancella ricerca"
          className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
        >
          <X size={13} />
        </button>
      ) : (
        <kbd className="shrink-0 rounded-md border border-border px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground">
          /
        </kbd>
      )}
    </div>
  );

  if (desk) {
    return (
      <div className="space-y-5">
        {intestazionePagina}
        <div className="grid items-start gap-5 deskwide:grid-cols-[minmax(0,1fr)_340px]">
          {/* Colonna di riepilogo: a destra sugli schermi ampi, sopra la
              tabella (su due colonne) su quelli più stretti. */}
          <aside className="grid gap-4 desk:grid-cols-2 deskwide:col-start-2 deskwide:row-start-1 deskwide:grid-cols-1">
            <div className="space-y-3">
              {totale}
              {esportaBtn}
            </div>
            {grafico}
            {prossime.length > 0 && (
              <div className="desk:col-span-2 deskwide:col-span-1">{prossimeBox}</div>
            )}
          </aside>
          <div className="min-w-0 space-y-4 deskwide:col-start-1 deskwide:row-start-1">
            {ricercaDesk}
            {filtri}
            {tabella}
          </div>
        </div>
        {finestre}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {intestazionePagina}
      {/*
       * Ricerca: il campo della pagina serve solo ad aprire la schermata di
       * ricerca a tutto schermo (RicercaStorico), dove si scrive davvero.
       * Il tocco mette comunque a fuoco questo campo, così su iPhone la
       * tastiera si apre subito e resta su quando il fuoco passa al campo
       * della schermata di ricerca.
       */}
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3">
        <Search size={16} className="shrink-0 text-muted-foreground" />
        <input
          value={ricerca}
          onFocus={() => setRicercaAperta(true)}
          onChange={() => setRicercaAperta(true)}
          placeholder="Cerca nella descrizione"
          aria-label="Cerca nella descrizione"
          className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {q && (
          <button
            type="button"
            onClick={() => setRicerca("")}
            aria-label="Cancella ricerca"
            className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <RicercaStorico
        open={ricercaAperta}
        valoreIniziale={ricerca}
        transazioni={state.transazioni}
        onAnnulla={chiudiRicerca}
        onApplica={(testo) => {
          setRicerca(testo);
          setRicercaAperta(false);
        }}
        chipPeriodo={
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
            <button
              onClick={() => {
                setPeriodoRange(null);
                setMeseSel(new Set());
              }}
              className={chipClass(!periodoRange && meseSel.size === 0)}
            >
              Sempre
            </button>
            {periodoRange && (
              <button
                onClick={() => setPeriodoRange(null)}
                className={`flex items-center gap-1 ${chipClass(true)}`}
              >
                <Calendar size={13} />
                {formatDay(periodoRange.da)} – {formatDay(periodoRange.a)}
              </button>
            )}
            {mesiDisponibili.map((m) => (
              <button key={m} onClick={() => toggleMese(m)} className={chipClass(meseSel.has(m))}>
                {monthChipLabel(m)}
              </button>
            ))}
          </div>
        }
      />

      {filtri}
      {grafico}
      {totale}
      {esportaBtn}
      {prossimeBox}
      <section className="space-y-2">
        {filtrate.length === 0 && (
          <EmptyState
            icon={q ? SearchX : ListFilter}
            title={q ? "Nessun risultato" : "Nessuna spesa in questo periodo"}
            description={
              q
                ? `Nessuna spesa corrisponde a "${q}". Prova con un altro termine o cambia periodo.`
                : "Prova ad allargare i filtri: un altro mese, oppure tutte le categorie."
            }
            {...(filtriAttivi ? { actionLabel: "Azzera i filtri", onAction: azzeraFiltri } : {})}
          />
        )}
        {filtrate.map((t) => {
          const c = state.categorie.find((x) => x.id === t.categoria);
          const Icon = iconFor(c?.icona ?? "wallet");
          return (
            <SwipeToDelete
              key={t.id}
              id={t.id}
              openId={openSwipeId}
              onOpenChange={setOpenSwipeId}
              className="card-surface"
              label={`Elimina ${t.nota || c?.nome || "transazione"}`}
              onDelete={() => setDaEliminare(t.id)}
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: `${c?.colore ?? "#9AA6A0"}22`,
                    color: c?.colore ?? "#9AA6A0",
                  }}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm">
                    <span className="truncate">{t.nota || (c?.nome ?? "Spesa")}</span>
                    {t.ricorrenteId && (
                      <span
                        title="Generata da una spesa ricorrente"
                        aria-label="Generata da una spesa ricorrente"
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
                      >
                        <Repeat size={10} />
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDay(t.data)} · {c?.nome ?? "Categoria eliminata"}
                  </p>
                </div>
                <span className="text-sm font-semibold">{eur(t.importo)}</span>
                <button
                  onClick={() =>
                    setDaDuplicare({ importo: t.importo, categoria: t.categoria, nota: t.nota })
                  }
                  className="p-1.5 text-muted-foreground"
                  aria-label="Duplica"
                >
                  <Copy size={16} />
                </button>
                <button
                  onClick={() => setDaModificare(t)}
                  className="p-1.5 text-muted-foreground"
                  aria-label="Modifica"
                >
                  <Pencil size={16} />
                </button>
              </div>
            </SwipeToDelete>
          );
        })}
      </section>

      {finestre}
    </div>
  );
}
