import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { iconFor } from "@/lib/icons";
import { eur, formatDay, todayISO } from "@/lib/format";
import { etichettaRipetizione } from "@/lib/scadenze";
import { dataInizioSettimanale, giornoRicorrenzaOggi } from "@/lib/ricorrenze";
import { RecurrenceFields, type RegoleRicorrenza } from "./RecurrenceFields";
import type { Scadenza } from "@/lib/types";
import { BottomSheet } from "./BottomSheet";
import { TrasformaIn } from "./TrasformaIn";
import type { Rif } from "@/lib/trasforma";

/** Ripetizioni proposte: coprono bollo, assicurazioni, IMU, revisione, documenti. */
const RIPETIZIONI: (number | null)[] = [null, 1, 2, 3, 4, 6, 12, 24, 36, 60, 120];
const PREAVVISI = [0, 1, 3, 7, 14, 30, 60];

const campoCls =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-primary";
const etichettaCls = "mb-1.5 block text-xs text-muted-foreground";

/** Numero da testo italiano ("182,50" → 182.5). NaN se non valido. */
const leggiImporto = (v: string) => Number(v.replace(/\./g, "").replace(",", "."));

/**
 * NUOVA / MODIFICA SCADENZA
 * Una finestra sola per entrambe: con "edit" valorizzato modifica, altrimenti
 * crea. "dataIniziale" serve al doppio clic sul calendario (crea in quel giorno).
 */
export function ScadenzaModal({
  open,
  onClose,
  edit,
  dataIniziale,
  onDelete,
  onTrasformata,
}: {
  open: boolean;
  onClose: () => void;
  edit: Scadenza | null;
  dataIniziale?: string | null;
  onDelete?: (id: string) => void;
  /** Dopo "Trasforma in": riceve il nuovo oggetto, per aprirne la modifica. */
  onTrasformata?: (nuovo: Rif) => void;
}) {
  const { state, addScadenza, updateScadenza } = useApp();
  const [nome, setNome] = useState("");
  const [importo, setImporto] = useState("");
  const [data, setData] = useState(todayISO());
  const [categoria, setCategoria] = useState("");
  const [ogniMesi, setOgniMesi] = useState<number | null>(12);
  const [preavviso, setPreavviso] = useState(7);
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState("");

  useEffect(() => {
    if (!open) return;
    setErrore("");
    if (edit) {
      setNome(edit.nome);
      setImporto(String(edit.importo).replace(".", ","));
      setData(edit.data);
      setCategoria(edit.categoria);
      setOgniMesi(edit.ogniMesi);
      setPreavviso(edit.preavviso);
      setNota(edit.nota);
    } else {
      setNome("");
      setImporto("");
      setData(dataIniziale ?? todayISO());
      setCategoria(state.categorie[0]?.id ?? "");
      setOgniMesi(12);
      setPreavviso(7);
      setNota("");
    }
    // Solo all'apertura: le categorie che cambiano mentre è aperta non devono
    // azzerare quello che l'utente sta scrivendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit, dataIniziale]);

  const salva = () => {
    const n = nome.trim();
    const imp = importo.trim() === "" ? 0 : leggiImporto(importo);
    if (!n) return setErrore("Scrivi il nome della scadenza");
    if (!Number.isFinite(imp) || imp < 0) return setErrore("Importo non valido");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErrore("Scegli la data");
    if (!categoria) return setErrore("Scegli una categoria");
    const valori = {
      nome: n,
      importo: imp,
      data,
      categoria,
      ogniMesi,
      preavviso,
      nota: nota.trim(),
    };
    if (edit) {
      updateScadenza(edit.id, valori);
      toast.success("Scadenza aggiornata");
    } else {
      addScadenza(valori);
      toast.success("Scadenza aggiunta");
    }
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form
        className="space-y-4 px-5"
        onSubmit={(e) => {
          e.preventDefault();
          salva();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {edit ? "Modifica scadenza" : "Nuova scadenza"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
          >
            <X size={16} />
          </button>
        </div>

        <div>
          <label className={etichettaCls} htmlFor="sc-nome">
            Nome
          </label>
          <input
            id="sc-nome"
            autoFocus
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setErrore("");
            }}
            placeholder="Bollo auto, assicurazione, IMU…"
            className={campoCls}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={etichettaCls} htmlFor="sc-importo">
              Importo previsto
            </label>
            <div className="relative">
              <input
                id="sc-importo"
                inputMode="decimal"
                value={importo}
                onChange={(e) => {
                  setImporto(e.target.value);
                  setErrore("");
                }}
                placeholder="0"
                className={`${campoCls} pr-8`}
              />
              <span className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
          </div>
          <div>
            <label className={etichettaCls} htmlFor="sc-data">
              {edit ? "Prossima scadenza" : "Scade il"}
            </label>
            <input
              id="sc-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              className={campoCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={etichettaCls} htmlFor="sc-ripeti">
              Si ripete
            </label>
            <select
              id="sc-ripeti"
              value={ogniMesi ?? ""}
              onChange={(e) => setOgniMesi(e.target.value ? Number(e.target.value) : null)}
              className={campoCls}
            >
              {RIPETIZIONI.map((m) => (
                <option key={m ?? 0} value={m ?? ""}>
                  {m ? etichettaRipetizione(m).replace(/^o/, "O") : "No, una volta sola"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={etichettaCls} htmlFor="sc-preavviso">
              Avvisami
            </label>
            <select
              id="sc-preavviso"
              value={preavviso}
              onChange={(e) => setPreavviso(Number(e.target.value))}
              className={campoCls}
            >
              {PREAVVISI.map((g) => (
                <option key={g} value={g}>
                  {g === 0 ? "Il giorno stesso" : g === 1 ? "1 giorno prima" : `${g} giorni prima`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className={etichettaCls}>Categoria</span>
          <div className="flex flex-wrap gap-2">
            {state.categorie.map((c) => {
              const Icon = iconFor(c.icona);
              const attiva = c.id === categoria;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategoria(c.id);
                    setErrore("");
                  }}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${
                    attiva ? "border-transparent" : "border-border text-muted-foreground"
                  }`}
                  style={attiva ? { backgroundColor: `${c.colore}26`, color: c.colore } : undefined}
                >
                  <Icon size={13} />
                  {c.nome}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className={etichettaCls} htmlFor="sc-nota">
            Nota (facoltativa)
          </label>
          <input
            id="sc-nota"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Targa, numero polizza, dove pagarla…"
            className={campoCls}
          />
        </div>

        {errore && <p className="text-xs text-danger">{errore}</p>}

        {edit && (
          <TrasformaIn
            da={{ tipo: "scadenza", id: edit.id }}
            scadenza={edit}
            onChiudi={onClose}
            onFatto={onTrasformata}
          />
        )}

        <div className="flex gap-2 pt-1">
          {edit && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(edit.id)}
              className="rounded-2xl border border-border px-4 py-3 text-sm text-danger hover:border-danger"
            >
              Elimina
            </button>
          )}
          <button
            type="submit"
            className="lime-fill flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
          >
            <Check size={16} /> {edit ? "Salva modifiche" : "Aggiungi scadenza"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

/**
 * SEGNA COME PAGATA
 * Importo e data già compilati (previsto e oggi), modificabili: il bollo può
 * costare qualche euro in più e lo si può aver pagato ieri.
 */
export function PagaScadenzaModal({
  scadenza,
  onClose,
}: {
  scadenza: Scadenza | null;
  onClose: () => void;
}) {
  const { pagaScadenza } = useApp();
  const [importo, setImporto] = useState("");
  const [data, setData] = useState(todayISO());
  const [errore, setErrore] = useState("");
  const [ultima, setUltima] = useState<Scadenza | null>(scadenza);

  useEffect(() => {
    if (!scadenza) return;
    setUltima(scadenza);
    setImporto(String(scadenza.importo).replace(".", ","));
    setData(todayISO());
    setErrore("");
  }, [scadenza]);

  const s = scadenza ?? ultima;

  const conferma = () => {
    if (!scadenza) return;
    const imp = leggiImporto(importo);
    if (!Number.isFinite(imp) || imp <= 0) return setErrore("Importo non valido");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErrore("Scegli la data");
    pagaScadenza(scadenza.id, { importo: imp, data });
    toast.success(
      scadenza.ogniMesi
        ? `${scadenza.nome}: pagata. Prossima scadenza spostata avanti.`
        : `${scadenza.nome}: pagata e archiviata.`,
    );
    onClose();
  };

  return (
    <BottomSheet open={!!scadenza} onClose={onClose}>
      {s && (
        <form
          className="space-y-4 px-5"
          onSubmit={(e) => {
            e.preventDefault();
            conferma();
          }}
        >
          <div>
            <h2 className="text-base font-semibold">Segna come pagata</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {s.nome} · scadeva il {formatDay(s.data)} · previsti {eur(s.importo)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={etichettaCls} htmlFor="pg-importo">
                Importo pagato
              </label>
              <div className="relative">
                <input
                  id="pg-importo"
                  autoFocus
                  inputMode="decimal"
                  value={importo}
                  onChange={(e) => {
                    setImporto(e.target.value);
                    setErrore("");
                  }}
                  className={`${campoCls} pr-8`}
                />
                <span className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                  €
                </span>
              </div>
            </div>
            <div>
              <label className={etichettaCls} htmlFor="pg-data">
                Pagata il
              </label>
              <input
                id="pg-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={campoCls}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            La spesa finisce nello Storico.{" "}
            {s.ogniMesi
              ? `La scadenza si sposta alla volta successiva (${etichettaRipetizione(s.ogniMesi)}).`
              : "Essendo una tantum, la scadenza viene archiviata."}
          </p>
          {errore && <p className="text-xs text-danger">{errore}</p>}
          <button
            type="submit"
            className="lime-fill flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
          >
            <Check size={16} /> Conferma pagamento
          </button>
        </form>
      )}
    </BottomSheet>
  );
}

const regoleIniziali = (): RegoleRicorrenza => ({
  cadenza: "mesi",
  intervallo: 1,
  giorno: giornoRicorrenzaOggi(),
  giornoSettimana: new Date().getDay(),
  fine: null,
});

/**
 * NUOVA SPESA RICORRENTE (stessa logica che c'era in Budget, che su computer
 * ora non mostra più le ricorrenti: stanno tutte in Scadenze).
 */
export function NuovaRicorrenteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, addRecurring } = useApp();
  const [nome, setNome] = useState("");
  const [importo, setImporto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [regole, setRegole] = useState<RegoleRicorrenza>(regoleIniziali);
  const [errore, setErrore] = useState("");

  useEffect(() => {
    if (!open) return;
    setNome("");
    setImporto("");
    setCategoria(state.categorie[0]?.id ?? "");
    setRegole(regoleIniziali());
    setErrore("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const crea = () => {
    const imp = leggiImporto(importo);
    if (!nome.trim()) return setErrore("Scrivi il nome della spesa");
    if (!Number.isFinite(imp) || imp <= 0) return setErrore("Importo non valido");
    if (!categoria) return setErrore("Scegli una categoria");
    // Mesi: si parte da oggi; settimane: dal giorno scelto, mai nel passato
    // (stessa regola di prima, vedi i commenti in routes/budget.tsx).
    const inizio =
      regole.cadenza === "settimane"
        ? dataInizioSettimanale(todayISO(), regole.giornoSettimana)
        : todayISO();
    addRecurring({
      nome: nome.trim(),
      categoria,
      importo: imp,
      giorno: Math.min(28, Math.max(1, regole.giorno)),
      attiva: true,
      cadenza: regole.cadenza,
      intervallo: regole.intervallo,
      inizio,
      fine: regole.fine,
    });
    toast.success("Spesa ricorrente creata");
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <form
        className="space-y-4 px-5"
        onSubmit={(e) => {
          e.preventDefault();
          crea();
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Nuova spesa ricorrente</h2>
            <p className="text-xs text-muted-foreground">
              Si registra da sola a ogni scadenza: affitto, abbonamenti, rate…
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_140px] gap-3">
          <div>
            <label className={etichettaCls} htmlFor="ri-nome">
              Nome
            </label>
            <input
              id="ri-nome"
              autoFocus
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                setErrore("");
              }}
              placeholder="Affitto, Netflix, palestra…"
              className={campoCls}
            />
          </div>
          <div>
            <label className={etichettaCls} htmlFor="ri-importo">
              Importo
            </label>
            <div className="relative">
              <input
                id="ri-importo"
                inputMode="decimal"
                value={importo}
                onChange={(e) => {
                  setImporto(e.target.value);
                  setErrore("");
                }}
                placeholder="0"
                className={`${campoCls} pr-8`}
              />
              <span className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
          </div>
        </div>

        <div>
          <span className={etichettaCls}>Categoria</span>
          <div className="flex flex-wrap gap-2">
            {state.categorie.map((c) => {
              const Icon = iconFor(c.icona);
              const attiva = c.id === categoria;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategoria(c.id);
                    setErrore("");
                  }}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${
                    attiva ? "border-transparent" : "border-border text-muted-foreground"
                  }`}
                  style={attiva ? { backgroundColor: `${c.colore}26`, color: c.colore } : undefined}
                >
                  <Icon size={13} />
                  {c.nome}
                </button>
              );
            })}
          </div>
        </div>

        <RecurrenceFields value={regole} onChange={setRegole} />

        {errore && <p className="text-xs text-danger">{errore}</p>}

        <button
          type="submit"
          className="lime-fill flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
        >
          <Check size={16} /> Crea ricorrente
        </button>
      </form>
    </BottomSheet>
  );
}
