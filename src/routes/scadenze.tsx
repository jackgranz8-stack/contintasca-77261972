import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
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
import {
  attive,
  etichettaDistanza,
  etichettaRipetizione,
  fondoMensile,
  occorrenzeTra,
  raggruppa,
  scadute,
  totaleProssimiGiorni,
  type Occorrenza,
} from "@/lib/scadenze";
import type { Scadenza } from "@/lib/types";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmPopup } from "@/components/ConfirmPopup";
import { PagaScadenzaModal, ScadenzaModal } from "@/components/ScadenzaModal";

export const Route = createFileRoute("/scadenze")({
  head: () => ({
    meta: [
      { title: "Scadenze — Conti in Tasca" },
      {
        name: "description",
        content: "Bollo, assicurazione, revisione, tasse: tutte le scadenze in un calendario.",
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

/*
 * SEZIONE SCADENZE (per ora pensata per il computer)
 *
 * In alto tre riquadri: prossimi 30 giorni, fondo da accantonare al mese,
 * scadute. Sotto il calendario del mese (pallini del colore della categoria)
 * e la lista raggruppata. "Mese / Lista" sceglie se vedere entrambi o solo la
 * lista a tutta larghezza. Clic su un giorno: lista filtrata su quel giorno;
 * doppio clic: nuova scadenza in quella data.
 */
function ScadenzePage() {
  const { state, deleteScadenza } = useApp();
  const oggi = todayISO();
  const lista = useMemo(() => attive(state), [state]);

  const [vista, setVista] = useState<"mese" | "lista">("mese");
  const [mese, setMese] = useState(currentMonth());
  const [giornoSel, setGiornoSel] = useState<string | null>(null);

  const [formAperto, setFormAperto] = useState(false);
  const [daModificare, setDaModificare] = useState<Scadenza | null>(null);
  const [dataNuova, setDataNuova] = useState<string | null>(null);
  const [daPagare, setDaPagare] = useState<Scadenza | null>(null);
  const [daEliminare, setDaEliminare] = useState<Scadenza | null>(null);

  const categoria = (id: string) => state.categorie.find((c) => c.id === id);

  const prossimi = totaleProssimiGiorni(lista, 30, oggi);
  const fondo = fondoMensile(lista, oggi);
  const inRitardo = scadute(lista, oggi);
  const gruppi = raggruppa(lista, oggi);

  const giorni = useMemo(() => giorniCalendario(mese), [mese]);
  const occMese = useMemo(
    () => occorrenzeTra(lista, giorni[0] ?? oggi, giorni[41] ?? oggi),
    [lista, giorni, oggi],
  );
  const perGiorno = useMemo(() => {
    const m = new Map<string, Occorrenza[]>();
    for (const o of occMese) m.set(o.data, [...(m.get(o.data) ?? []), o]);
    return m;
  }, [occMese]);

  const nuova = (data: string | null = null) => {
    setDaModificare(null);
    setDataNuova(data);
    setFormAperto(true);
  };
  const modifica = (s: Scadenza) => {
    setDaModificare(s);
    setDataNuova(null);
    setFormAperto(true);
  };

  /* ---------- una riga della lista ---------- */
  const riga = (s: Scadenza, data = s.data, prossima = true) => {
    const c = categoria(s.categoria);
    const Icon = iconFor(c?.icona ?? "wallet");
    const colore = c?.colore ?? "#9AA6A0";
    const scaduta = prossima && data < oggi;
    return (
      <li
        key={`${s.id}-${data}`}
        onDoubleClick={() => modifica(s)}
        className="group flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-surface-2/50"
      >
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: `${colore}22`, color: colore }}
        >
          <Icon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{s.nome}</p>
          <p
            className={`truncate text-[11px] ${scaduta ? "text-danger" : "text-muted-foreground"}`}
          >
            {formatDay(data)} · {prossima ? etichettaDistanza(data, oggi) : "ripetizione"} ·{" "}
            {etichettaRipetizione(s.ogniMesi)}
          </p>
        </div>
        <span className="text-sm font-semibold whitespace-nowrap">{eur(s.importo)}</span>
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => modifica(s)}
            title="Modifica"
            aria-label={`Modifica ${s.nome}`}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => setDaEliminare(s)}
            title="Elimina"
            aria-label={`Elimina ${s.nome}`}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-danger/15 hover:text-danger"
          >
            <Trash2 size={14} />
          </button>
        </div>
        {prossima ? (
          <button
            type="button"
            onClick={() => setDaPagare(s)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
              scaduta ? "lime-fill" : "border border-border hover:border-primary hover:text-primary"
            }`}
          >
            Pagata
          </button>
        ) : (
          <span className="w-[58px]" aria-hidden />
        )}
      </li>
    );
  };

  /* ---------- blocchi ---------- */
  const riquadri = (
    <div className="grid grid-cols-3 gap-4">
      <div className="card-surface p-5">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock size={14} /> Prossimi 30 giorni
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">{eur(prossimi.totale)}</p>
        <p className="text-[11px] text-muted-foreground">
          {prossimi.numero === 0
            ? "Nessuna scadenza"
            : prossimi.numero === 1
              ? "1 scadenza"
              : `${prossimi.numero} scadenze`}
        </p>
      </div>
      <div className="card-surface p-5">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <PiggyBank size={14} /> Fondo scadenze
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">
          {eur(fondo)}
          <span className="text-sm font-normal text-muted-foreground">/mese</span>
        </p>
        <p className="text-[11px] text-muted-foreground">
          da mettere da parte per coprire i prossimi 12 mesi
        </p>
      </div>
      <div
        className="card-surface p-5"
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
          const occ = perGiorno.get(g) ?? [];
          const sel = g === giornoSel;
          const eOggi = g === oggi;
          const totale = occ.reduce((a, o) => a + o.scadenza.importo, 0);
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGiornoSel(sel ? null : g)}
              onDoubleClick={() => nuova(g)}
              title={
                occ.length
                  ? `${occ.map((o) => o.scadenza.nome).join(", ")} · ${eur(totale)}`
                  : "Doppio clic: nuova scadenza in questo giorno"
              }
              className={`flex h-14 flex-col items-center justify-start gap-1 rounded-xl pt-1.5 text-xs transition-colors ${
                sel
                  ? "bg-[var(--nav-pill)] ring-1 ring-primary"
                  : occ.length
                    ? "bg-surface-2/50 hover:bg-surface-2"
                    : "hover:bg-surface-2/60"
              } ${delMese ? "" : "opacity-35"}`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full ${
                  eOggi ? "lime-fill font-semibold" : ""
                }`}
              >
                {fromISO(g).getDate()}
              </span>
              {occ.length > 0 && (
                <span className="flex gap-0.5">
                  {occ.slice(0, 3).map((o) => (
                    <span
                      key={o.scadenza.id}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: categoria(o.scadenza.categoria)?.colore ?? "#9AA6A0",
                      }}
                    />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        Clic su un giorno per vederne le scadenze · doppio clic per aggiungerne una
      </p>
    </section>
  );

  const occGiorno = giornoSel ? (perGiorno.get(giornoSel) ?? []) : [];

  const elenco = (
    <section className="card-surface p-5">
      {giornoSel ? (
        <>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="text-sm font-semibold">Scadenze del {giornoEsteso(giornoSel)}</h2>
            <button
              type="button"
              onClick={() => setGiornoSel(null)}
              className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <X size={12} /> Mostra tutte
            </button>
          </div>
          {occGiorno.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-muted-foreground">Nessuna scadenza in questo giorno.</p>
              <button
                type="button"
                onClick={() => nuova(giornoSel)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs hover:border-primary hover:text-primary"
              >
                <Plus size={14} /> Aggiungi il {giornoEsteso(giornoSel)}
              </button>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {occGiorno.map((o) => riga(o.scadenza, o.data, o.prossima))}
            </ul>
          )}
        </>
      ) : lista.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarClock}
          title="Nessuna scadenza"
          description="Bollo, assicurazione, revisione, IMU, documenti: inseriscile una volta e l'app ti ricorda quando arrivano e quanto mettere da parte."
          actionLabel="Aggiungi la prima"
          onAction={() => nuova()}
        />
      ) : (
        <div className="space-y-4">
          {gruppi.map((g) => (
            <div key={g.chiave}>
              <h3
                className={`mb-1 px-2 text-[11px] font-medium tracking-wide uppercase ${
                  g.chiave === "scadute" ? "text-danger" : "text-muted-foreground"
                }`}
              >
                {g.titolo} · {eur(g.voci.reduce((a, s) => a + s.importo, 0))}
              </h3>
              <ul className="space-y-0.5">{g.voci.map((s) => riga(s))}</ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Scadenze</h1>
        <div
          role="tablist"
          aria-label="Vista"
          className="ml-auto flex overflow-hidden rounded-xl border border-border text-xs"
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
        <button
          type="button"
          onClick={() => nuova()}
          className="lime-fill flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold"
        >
          <Plus size={16} strokeWidth={2.6} /> Nuova scadenza
        </button>
      </header>

      {riquadri}

      {vista === "mese" ? (
        <div className="grid items-start gap-5 desk:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {calendario}
          {elenco}
        </div>
      ) : (
        elenco
      )}

      <ScadenzaModal
        open={formAperto}
        onClose={() => setFormAperto(false)}
        edit={daModificare}
        dataIniziale={dataNuova}
        onDelete={(id) => {
          const s = lista.find((x) => x.id === id) ?? null;
          setFormAperto(false);
          setDaEliminare(s);
        }}
      />
      <PagaScadenzaModal scadenza={daPagare} onClose={() => setDaPagare(null)} />
      <ConfirmPopup
        open={!!daEliminare}
        onClose={() => setDaEliminare(null)}
        title="Eliminare la scadenza?"
        description={
          daEliminare
            ? `"${daEliminare.nome}" sparisce da lista e calendario. Le spese già pagate restano nello Storico.`
            : undefined
        }
        confirmLabel="Elimina"
        onConfirm={() => {
          if (daEliminare) {
            deleteScadenza(daEliminare.id);
            toast.success("Scadenza eliminata");
          }
          setDaEliminare(null);
        }}
      />
    </div>
  );
}
