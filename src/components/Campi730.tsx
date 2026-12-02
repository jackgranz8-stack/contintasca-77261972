import { useEffect, useMemo, useState } from "react";
import { Camera, X } from "lucide-react";
import { VOCI_730, proponi730, voce730 } from "@/lib/detrazioni730";
import { linkScontrini } from "@/lib/scontrini";

/**
 * 730 E SCONTRINO, nel foglio della spesa: due chip, niente di più.
 *
 * - Chip "730": spenta di base. Se la descrizione fa pensare a una spesa
 *   detraibile ha un puntino che lo suggerisce; un tocco la accende con la
 *   voce proposta (o apre la scelta della voce). Accesa, un tocco apre i
 *   dettagli: voce, pagamento in contanti, togli.
 * - Chip con la fotocamera: scatta o sceglie la foto dello scontrino; con la
 *   foto mostra la miniatura e una X per toglierla.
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
  const [dettagli, setDettagli] = useState(false);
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
  const chip = "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs";

  const tocca730 = () => {
    if (!voce && proposta) {
      onDetrazione(proposta.id);
      return;
    }
    setDettagli((v) => !v);
  };

  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={tocca730}
          aria-pressed={Boolean(voce)}
          title={
            voce
              ? `Nel 730: ${voce.titolo}`
              : proposta
                ? `Può andare nel 730: ${proposta.titolo}`
                : "Segna come detraibile nel 730"
          }
          className={`${chip} ${
            voce
              ? "border-primary bg-surface-2 font-semibold text-foreground"
              : "border-border bg-surface text-muted-foreground"
          }`}
        >
          730
          {voce ? (
            <span className="max-w-[9rem] truncate font-normal text-muted-foreground">
              · {voce.titolo}
            </span>
          ) : (
            proposta && (
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="suggerito" />
            )
          )}
        </button>

        {puoCaricare && (
          <label
            className={`${chip} cursor-pointer text-muted-foreground ${
              haFoto ? "border-primary bg-surface-2 pl-1" : "border-border bg-surface"
            }`}
            title={haFoto ? "Cambia la foto dello scontrino" : "Foto dello scontrino"}
          >
            {anteprima ? (
              <img src={anteprima} alt="" className="h-6 w-6 rounded-full object-cover" />
            ) : (
              <Camera size={15} />
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Foto dello scontrino"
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
            aria-label="Togli la foto dello scontrino"
            className="-ml-1 rounded-full p-1 text-muted-foreground hover:bg-surface-2"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {dettagli && (
        <div className="mt-2 space-y-2 rounded-2xl border border-border bg-surface p-3">
          <div className="flex flex-wrap gap-1.5">
            {VOCI_730.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  onDetrazione(v.id);
                  if (!voce) setDettagli(false);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] ${
                  v.id === detrazione
                    ? "border-primary bg-surface-2 text-foreground"
                    : "border-border text-muted-foreground"
                }`}
              >
                {v.titolo}
              </button>
            ))}
          </div>
          {voce && (
            <div className="flex items-center gap-2 border-t border-border pt-2 text-[11px]">
              <button
                type="button"
                onClick={() => onTracciabile(!tracciabile)}
                aria-pressed={!tracciabile}
                className={`rounded-full border px-2.5 py-1 ${
                  !tracciabile
                    ? "border-warn bg-warn/10 text-warn"
                    : "border-border text-muted-foreground"
                }`}
              >
                Pagata in contanti
              </button>
              <span className="min-w-0 flex-1 text-muted-foreground">
                {!tracciabile &&
                  (voce.tracciabilita === "eccezioni"
                    ? "Vale solo per farmaci e strutture pubbliche"
                    : "Così non è detraibile")}
              </span>
              <button
                type="button"
                onClick={() => {
                  onDetrazione(null);
                  setDettagli(false);
                }}
                className="text-muted-foreground underline"
              >
                Togli
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
