import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Sparkles, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { iconFor } from "@/lib/icons";
import { eur, formatDay, todayISO } from "@/lib/format";
import { PREAVVISI, RIPETIZIONI, etichettaPreavviso, etichettaRipetizione } from "@/lib/scadenze";
import { dataInizioSettimanale, giornoRicorrenzaDa, giornoRicorrenzaOggi } from "@/lib/ricorrenze";
import { RecurrenceFields, type RegoleRicorrenza } from "./RecurrenceFields";
import type { Scadenza } from "@/lib/types";
import { BottomSheet } from "./BottomSheet";
import { useCategoriaAutomatica } from "@/hooks/use-categoria-automatica";
import { TrasformaIn } from "./TrasformaIn";
import { ChiudiX } from "./Chiudi";
import { Campi730, useCampi730 } from "./Campi730";
import { SuggerimentoLegge } from "./SuggerimentoLegge";
import { regolaPerNome, type RegolaDiLegge } from "@/lib/scadenzeDiLegge";
import { regolaDaAI } from "@/lib/regolaAI";
import type { Rif } from "@/lib/trasforma";

const campoCls =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-primary";
const etichettaCls = "mb-1.5 block text-xs text-muted-foreground";

/** Numero da testo italiano ("182,50" → 182.5). NaN se non valido. */
const leggiImporto = (v: string) => Number(v.replace(/\./g, "").replace(",", "."));

/** Valori già scritti nel foglio della spesa, da portare con sé cambiando tipo. */
export type ValoriIniziali = {
  nome?: string;
  importo?: string;
  categoria?: string;
  data?: string | null;
};

/**
 * MODULO SCADENZA (nuova o da modificare)
 * Usato da solo nella finestra ScadenzaModal e, senza intestazione, dentro il
 * foglio della nuova spesa quando si sceglie il tipo "Scadenza".
 * L'importo può essere 0 (o vuoto): per una scadenza conta anche solo la data.
 */
export function ScadenzaForm({
  edit,
  iniziale,
  onDone,
  onDelete,
  onTrasformata,
  intestazione = true,
}: {
  edit: Scadenza | null;
  iniziale?: ValoriIniziali | undefined;
  onDone: () => void;
  onDelete?: ((id: string) => void) | undefined;
  onTrasformata?: ((nuovo: Rif) => void) | undefined;
  intestazione?: boolean;
}) {
  const { state, addScadenza, updateScadenza } = useApp();
  const [nome, setNome] = useState(edit?.nome ?? iniziale?.nome ?? "");
  const [importo, setImporto] = useState(
    edit ? String(edit.importo).replace(".", ",") : (iniziale?.importo ?? ""),
  );
  const [data, setData] = useState(edit?.data ?? iniziale?.data ?? todayISO());
  const [categoria, setCategoria] = useState(
    edit?.categoria ?? iniziale?.categoria ?? state.categorie[0]?.id ?? "",
  );
  // Categoria proposta dal nome (storico di spese, ricorrenti e scadenze, poi AI).
  const auto = useCategoriaAutomatica(setCategoria, !!edit);
  const [ogniMesi, setOgniMesi] = useState<number | null>(edit ? edit.ogniMesi : 12);
  const [preavviso, setPreavviso] = useState(edit?.preavviso ?? 7);
  const [nota, setNota] = useState(edit?.nota ?? "");
  const [errore, setErrore] = useState("");

  // Scadenza di legge: prima le parole della tabella (subito, mentre si
  // scrive), poi, lasciando il campo, l'AI che sceglie fra le voci della tabella.
  const regolaLocale = useMemo(() => regolaPerNome(nome), [nome]);
  const [regolaAI, setRegolaAI] = useState<{ nome: string; regola: RegolaDiLegge } | null>(null);
  const [nascosta, setNascosta] = useState<string | null>(null);
  const regolaLegge =
    regolaLocale ?? (regolaAI && regolaAI.nome === nome.trim() ? regolaAI.regola : null);
  const cercaConAI = (testo: string) => {
    const t = testo.trim();
    if (regolaPerNome(t) || t.length < 4) return;
    void regolaDaAI(t).then((r) => {
      if (r) setRegolaAI({ nome: t, regola: r });
    });
  };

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
    onDone();
  };

  return (
    <form
      className="space-y-4 px-5"
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
    >
      {intestazione && (
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {edit ? "Modifica scadenza" : "Nuova scadenza"}
          </h2>
          <button
            type="button"
            onClick={onDone}
            aria-label="Chiudi"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
          >
            <X size={16} />
          </button>
        </div>
      )}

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
          onBlur={(e) => {
            auto.proponi(e.target.value);
            cercaConAI(e.target.value);
          }}
          placeholder="Bollo auto, assicurazione, IMU…"
          className={campoCls}
        />
      </div>

      {regolaLegge && regolaLegge.id !== nascosta && (
        <SuggerimentoLegge
          key={regolaLegge.id}
          regola={regolaLegge}
          daAI={!regolaLocale}
          onChiudi={() => setNascosta(regolaLegge.id)}
          onApplica={(v) => {
            setOgniMesi(v.ogniMesi);
            setPreavviso(v.preavviso);
            if (v.data) setData(v.data);
            if (v.importo !== null && importo.trim() === "")
              setImporto(String(v.importo).replace(".", ","));
            setErrore("");
          }}
        />
      )}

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
                {etichettaPreavviso(g)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className={etichettaCls}>
          Categoria
          {auto.daAI && (
            <span className="ml-1.5 inline-flex items-center gap-1 text-primary">
              <Sparkles size={11} /> suggerita dall&apos;AI
            </span>
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          {state.categorie.map((c) => {
            const Icon = iconFor(c.icona);
            const attiva = c.id === categoria;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  auto.scegliAMano(c.id);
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
          onChiudi={onDone}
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
  );
}

/**
 * NUOVA / MODIFICA SCADENZA, in una finestra a sé (modifica dalla sezione
 * Scadenze). Il modulo si ricrea a ogni apertura, così parte sempre dai
 * valori giusti.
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
  const aperture = useRef(0);
  const [chiave, setChiave] = useState(0);
  const [ultima, setUltima] = useState<Scadenza | null>(edit);
  useEffect(() => {
    if (!open) return;
    aperture.current += 1;
    setChiave(aperture.current);
    setUltima(edit);
  }, [open, edit]);
  return (
    <BottomSheet open={open} onClose={onClose}>
      <ScadenzaForm
        key={chiave}
        edit={open ? edit : ultima}
        iniziale={{ data: dataIniziale ?? null }}
        onDone={onClose}
        onDelete={onDelete}
        onTrasformata={onTrasformata}
      />
    </BottomSheet>
  );
}

const regoleDa = (data: string): RegoleRicorrenza => ({
  cadenza: "mesi",
  intervallo: 1,
  giorno: data ? giornoRicorrenzaDa(data) : giornoRicorrenzaOggi(),
  giornoSettimana: data ? new Date(data + "T00:00:00").getDay() : new Date().getDay(),
  fine: null,
});

/**
 * MODULO NUOVA SPESA RICORRENTE: quello che c'era prima in Budget, usato dentro
 * il foglio della nuova spesa quando si sceglie il tipo "Ricorrente".
 */
export function RicorrenteForm({
  iniziale,
  onDone,
  intestazione = true,
}: {
  iniziale?: ValoriIniziali | undefined;
  onDone: () => void;
  intestazione?: boolean;
}) {
  const { state, addRecurring, updateRecurring } = useApp();
  const data = iniziale?.data ?? todayISO();
  const campi730 = useCampi730();
  const [nome, setNome] = useState(iniziale?.nome ?? "");
  const [importo, setImporto] = useState(iniziale?.importo ?? "");
  const [categoria, setCategoria] = useState(iniziale?.categoria ?? state.categorie[0]?.id ?? "");
  // Categoria proposta dal nome (storico di spese, ricorrenti e scadenze, poi AI).
  const auto = useCategoriaAutomatica(setCategoria);
  const [regole, setRegole] = useState<RegoleRicorrenza>(() => regoleDa(data));
  const [errore, setErrore] = useState("");

  const crea = () => {
    const imp = leggiImporto(importo);
    if (!nome.trim()) return setErrore("Scrivi il nome della spesa");
    if (!Number.isFinite(imp) || imp <= 0) return setErrore("Importo non valido");
    if (!categoria) return setErrore("Scegli una categoria");
    // Mesi: si parte da oggi; settimane: dal giorno scelto, mai nel passato
    // (stessa regola di prima, vedi i commenti in routes/budget.tsx).
    const base = data > todayISO() ? data : todayISO();
    const inizio =
      regole.cadenza === "settimane" ? dataInizioSettimanale(base, regole.giornoSettimana) : base;
    const id = addRecurring({
      nome: nome.trim(),
      categoria,
      importo: imp,
      giorno: Math.min(28, Math.max(1, regole.giorno)),
      attiva: true,
      cadenza: regole.cadenza,
      intervallo: regole.intervallo,
      inizio,
      fine: regole.fine,
      ...campi730.valori,
    });
    campi730.salvaAllegati(id, (allegati) => updateRecurring(id, { allegati }));
    toast.success("Spesa ricorrente creata");
    onDone();
  };

  return (
    <form
      className="space-y-4 px-5"
      onSubmit={(e) => {
        e.preventDefault();
        crea();
      }}
    >
      {intestazione && (
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Nuova spesa ricorrente</h2>
            <p className="text-xs text-muted-foreground">
              Si registra da sola a ogni scadenza: affitto, abbonamenti, rate…
            </p>
          </div>
          <button
            type="button"
            onClick={onDone}
            aria-label="Chiudi"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-muted-foreground"
          >
            <X size={16} />
          </button>
        </div>
      )}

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
            onBlur={(e) => auto.proponi(e.target.value)}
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
        <span className={etichettaCls}>
          Categoria
          {auto.daAI && (
            <span className="ml-1.5 inline-flex items-center gap-1 text-primary">
              <Sparkles size={11} /> suggerita dall&apos;AI
            </span>
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          {state.categorie.map((c) => {
            const Icon = iconFor(c.icona);
            const attiva = c.id === categoria;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  auto.scegliAMano(c.id);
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

      <Campi730
        descrizione={nome}
        nomeCategoria={state.categorie.find((c) => c.id === categoria)?.nome ?? ""}
        data={data}
        {...campi730.props}
      />

      {errore && <p className="text-xs text-danger">{errore}</p>}

      <button
        type="submit"
        className="lime-fill flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
      >
        <Check size={16} /> Crea ricorrente
      </button>
    </form>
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
  // Il modulo si ricrea a ogni scadenza aperta, così parte sempre pulito
  // (importo previsto, data di oggi, nessun 730 né foto).
  const [ultima, setUltima] = useState<Scadenza | null>(scadenza);
  const aperture = useRef(0);
  const [chiave, setChiave] = useState(0);
  useEffect(() => {
    if (!scadenza) return;
    setUltima(scadenza);
    aperture.current += 1;
    setChiave(aperture.current);
  }, [scadenza]);
  const s = scadenza ?? ultima;
  return (
    <BottomSheet open={!!scadenza} onClose={onClose}>
      {s && <ModuloPagamento key={chiave} s={s} attiva={!!scadenza} onClose={onClose} />}
    </BottomSheet>
  );
}

function ModuloPagamento({
  s,
  attiva,
  onClose,
}: {
  s: Scadenza;
  attiva: boolean;
  onClose: () => void;
}) {
  const { state, pagaScadenza, updateTransaction } = useApp();
  const categoriaNome = (id: string) => state.categorie.find((c) => c.id === id)?.nome ?? "";
  const [importo, setImporto] = useState(String(s.importo).replace(".", ","));
  const [data, setData] = useState(todayISO());
  const [errore, setErrore] = useState("");
  const campi730 = useCampi730();

  const conferma = () => {
    if (!attiva) return;
    const imp = leggiImporto(importo);
    if (!Number.isFinite(imp) || imp <= 0) return setErrore("Importo non valido");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return setErrore("Scegli la data");
    const spesaId = pagaScadenza(s.id, { importo: imp, data, ...campi730.valori });
    campi730.salvaAllegati(spesaId, (allegati) => updateTransaction(spesaId, { allegati }));
    toast.success(
      s.ogniMesi
        ? `${s.nome}: pagata. Prossima scadenza spostata avanti.`
        : `${s.nome}: pagata e archiviata.`,
    );
    onClose();
  };

  return (
    <form
      className="space-y-4 px-5"
      onSubmit={(e) => {
        e.preventDefault();
        conferma();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Segna come pagata</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {s.nome} · scadeva il {formatDay(s.data)} · previsti {eur(s.importo)}
          </p>
        </div>
        <ChiudiX onClick={onClose} />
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
      <Campi730
        descrizione={s.nome}
        nomeCategoria={categoriaNome(s.categoria)}
        data={data}
        {...campi730.props}
      />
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
  );
}
