import { useEffect, useMemo, useState } from "react";
import { Camera, Check, FileText, Plus, TriangleAlert, X } from "lucide-react";
import { VOCI_730, proponi730, voce730 } from "@/lib/detrazioni730";
import { linkScontrini } from "@/lib/scontrini";

/**
 * 730 E SCONTRINO, nel foglio della spesa.
 *
 * - Se la descrizione (o la categoria) fa pensare a una spesa detraibile,
 *   propone la voce del 730: si aggiunge con un tocco, mai da sola.
 * - Con il segno 730 chiede se la spesa è stata pagata in modo tracciabile,
 *   perché quasi sempre è la condizione per detrarla.
 * - La foto dello scontrino si scatta o si sceglie dalla galleria; viene
 *   caricata quando si salva la spesa (serve l'accesso con account).
 */
export function Campi730({
  descrizione,
  nomeCategoria,
  detrazione,
  onDetrazione,
  tracciabile,
  onTracciabile,
  fotoNuova,
  onFotoNuova,
  fotoSalvata,
  onTogliFotoSalvata,
  puoCaricare,
}: {
  descrizione: string;
  nomeCategoria: string;
  detrazione: string | null;
  onDetrazione: (id: string | null) => void;
  tracciabile: boolean;
  onTracciabile: (v: boolean) => void;
  fotoNuova: File | null;
  onFotoNuova: (f: File | null) => void;
  /** Percorso della foto già salvata (modifica di una spesa). */
  fotoSalvata: string | null;
  onTogliFotoSalvata: () => void;
  puoCaricare: boolean;
}) {
  const [scelta, setScelta] = useState(false);
  const [scartata, setScartata] = useState<string | null>(null);
  const proposta = useMemo(
    () => proponi730(descrizione, nomeCategoria),
    [descrizione, nomeCategoria],
  );
  const voce = voce730(detrazione);

  // Anteprima: della foto appena scelta (locale) o di quella già salvata.
  const [anteprima, setAnteprima] = useState<string | null>(null);
  useEffect(() => {
    if (fotoNuova) {
      const url = URL.createObjectURL(fotoNuova);
      setAnteprima(url);
      return () => URL.revokeObjectURL(url);
    }
    if (fotoSalvata) {
      let attivo = true;
      void linkScontrini([fotoSalvata]).then((m) => {
        if (attivo) setAnteprima(m[fotoSalvata] ?? null);
      });
      return () => {
        attivo = false;
      };
    }
    setAnteprima(null);
    return undefined;
  }, [fotoNuova, fotoSalvata]);

  const haFoto = Boolean(fotoNuova || fotoSalvata);

  return (
    <div className="mb-3 space-y-2.5 rounded-2xl border border-border bg-surface px-4 py-3">
      {/* ---------- segno 730 ---------- */}
      {voce ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <FileText size={15} className="shrink-0 text-primary" />
            <span className="flex-1 truncate text-sm">
              Nel 730 · <span className="font-medium">{voce.titolo}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                onDetrazione(null);
                setScartata(voce.id);
              }}
              aria-label="Togli dal 730"
              className="rounded-full p-1 text-muted-foreground hover:bg-surface-2"
            >
              <X size={14} />
            </button>
          </div>
          <label className="flex items-center gap-3 text-xs">
            <span className="flex-1 text-muted-foreground">
              Pagata con carta, bancomat o bonifico
            </span>
            <button
              type="button"
              onClick={() => onTracciabile(!tracciabile)}
              aria-pressed={tracciabile}
              className={`h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors ${tracciabile ? "lime-fill" : "bg-surface-2"}`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-background transition-transform ${tracciabile ? "translate-x-4" : ""}`}
              />
            </button>
          </label>
          {!tracciabile && (
            <p className="flex gap-1.5 text-[11px] text-warn">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" />
              {voce.tracciabilita === "eccezioni"
                ? "In contanti vale solo per farmaci, dispositivi medici e strutture pubbliche o convenzionate."
                : "Pagata in contanti non si può detrarre."}
            </p>
          )}
          {voce.condizione && (
            <p className="text-[11px] text-muted-foreground">{voce.condizione}</p>
          )}
        </div>
      ) : proposta && proposta.id !== scartata ? (
        <div className="flex items-center gap-2">
          <FileText size={15} className="shrink-0 text-primary" />
          <span className="min-w-0 flex-1 text-sm">
            Può andare nel 730: <span className="font-medium">{proposta.titolo}</span>
            {proposta.condizione && (
              <span className="block text-[11px] text-muted-foreground">{proposta.condizione}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onDetrazione(proposta.id)}
            className="lime-fill shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
          >
            Aggiungi
          </button>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => setScelta((v) => !v)}
            aria-expanded={scelta}
            className="flex w-full items-center gap-2 text-left text-sm text-muted-foreground"
          >
            <FileText size={15} className="shrink-0" />
            <span className="flex-1">Detraibile nel 730?</span>
            <Plus size={15} className={`transition-transform ${scelta ? "rotate-45" : ""}`} />
          </button>
          {scelta && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {VOCI_730.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onDetrazione(v.id);
                    setScelta(false);
                  }}
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground"
                >
                  {v.titolo}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- scontrino ---------- */}
      <div className="flex items-center gap-3 border-t border-border pt-2.5">
        {anteprima ? (
          <a href={anteprima} target="_blank" rel="noreferrer" className="shrink-0">
            <img
              src={anteprima}
              alt="Scontrino"
              className="h-11 w-11 rounded-lg border border-border object-cover"
            />
          </a>
        ) : (
          <Camera size={15} className="shrink-0 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">
          {haFoto ? (
            <span className="flex items-center gap-1 text-foreground">
              <Check size={13} className="text-primary" />
              Scontrino {fotoNuova ? "pronto" : "salvato"}
            </span>
          ) : puoCaricare ? (
            "Scontrino"
          ) : (
            "Scontrino: serve l'accesso con account"
          )}
        </span>
        {puoCaricare && (
          <label className="shrink-0 cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs hover:border-primary">
            {haFoto ? "Cambia" : "Aggiungi foto"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f) onFotoNuova(f);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {haFoto && (
          <button
            type="button"
            onClick={() => (fotoNuova ? onFotoNuova(null) : onTogliFotoSalvata())}
            aria-label="Togli la foto"
            className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-surface-2"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
