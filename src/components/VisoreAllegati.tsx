import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  eImmagine,
  estensione,
  linkScontrini,
  nomeFileScontrino,
  scaricaFoto,
} from "@/lib/scontrini";
import { SceltaAllegato } from "./SceltaAllegato";

export type VoceAllegato = {
  /** Indirizzo da cui vederlo (link temporaneo o anteprima locale). */
  url: string | null;
  /** Nome del file quando lo si scarica. */
  nome: string;
  immagine: boolean;
};

/**
 * ALLEGATI A TUTTO SCHERMO: foto e PDF di una spesa, uno alla volta con le
 * frecce. Per ognuno "Scarica" (sul telefono apre il foglio di condivisione) e,
 * se si sta modificando la spesa, "Togli" e "Aggiungi".
 */
export function VisoreAllegati({
  voci,
  iniziale = 0,
  onChiudi,
  onTogli,
  onAggiungi,
}: {
  voci: VoceAllegato[];
  iniziale?: number;
  onChiudi: () => void;
  onTogli?: ((indice: number) => void) | undefined;
  onAggiungi?: ((files: File[]) => void) | undefined;
}) {
  const [i, setI] = useState(Math.min(iniziale, Math.max(0, voci.length - 1)));
  const [scarico, setScarico] = useState(false);
  const [scelta, setScelta] = useState(false);
  const voce = voci[i];

  useEffect(() => {
    if (i > voci.length - 1) setI(Math.max(0, voci.length - 1));
  }, [voci.length, i]);

  useEffect(() => {
    const tasti = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onChiudi();
      } else if (e.key === "ArrowRight") setI((v) => Math.min(voci.length - 1, v + 1));
      else if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener("keydown", tasti, true);
    return () => window.removeEventListener("keydown", tasti, true);
  }, [onChiudi, voci.length]);

  const pulsante =
    "flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm text-white backdrop-blur hover:bg-white/25 disabled:opacity-40";
  const freccia =
    "absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25";

  return createPortal(
    <div
      data-overlay
      role="dialog"
      aria-label="Allegati"
      className="fixed inset-0 z-[200] flex flex-col bg-black/90"
      onClick={onChiudi}
    >
      <div className="flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="px-2 text-sm text-white/80">
          {voci.length > 1 ? `${i + 1} di ${voci.length}` : ""}
        </span>
        <button type="button" onClick={onChiudi} aria-label="Chiudi" className={pulsante}>
          <X size={18} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3">
        {!voce ? null : voce.immagine && voce.url ? (
          <img
            src={voce.url}
            alt={voce.nome}
            className="max-h-full max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <div
            className="flex flex-col items-center gap-3 rounded-2xl bg-white/10 px-8 py-10 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <FileText size={48} />
            <span className="max-w-[16rem] truncate text-sm">{voce.nome}</span>
            {voce.url && (
              <a href={voce.url} target="_blank" rel="noreferrer" className={pulsante}>
                <ExternalLink size={16} /> Apri
              </a>
            )}
          </div>
        )}
        {i > 0 && (
          <button
            type="button"
            aria-label="Precedente"
            onClick={(e) => {
              e.stopPropagation();
              setI(i - 1);
            }}
            className={`${freccia} left-3`}
          >
            <ChevronLeft size={20} />
          </button>
        )}
        {i < voci.length - 1 && (
          <button
            type="button"
            aria-label="Successivo"
            onClick={(e) => {
              e.stopPropagation();
              setI(i + 1);
            }}
            className={`${freccia} right-3`}
          >
            <ChevronRight size={20} />
          </button>
        )}
      </div>

      <div
        className="flex flex-wrap justify-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {voce?.url && (
          <button
            type="button"
            disabled={scarico}
            onClick={() => {
              setScarico(true);
              void scaricaFoto(voce.url!, voce.nome).then((ok) => {
                setScarico(false);
                if (!ok) toast.error("Download non riuscito, riprova");
              });
            }}
            className={pulsante}
          >
            <Download size={16} /> {scarico ? "Preparo…" : "Scarica"}
          </button>
        )}
        {onAggiungi && (
          <div className="relative">
            <button type="button" onClick={() => setScelta((v) => !v)} className={pulsante}>
              <Plus size={16} /> Aggiungi
            </button>
            {scelta && (
              <SceltaAllegato
                scuro
                sopra
                onScelti={(files) => {
                  setScelta(false);
                  onAggiungi(files);
                }}
                onChiudi={() => setScelta(false)}
              />
            )}
          </div>
        )}
        {onTogli && voce && (
          <button type="button" onClick={() => onTogli(i)} className={pulsante}>
            <Trash2 size={16} /> Togli
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Voci per il visore a partire dagli allegati salvati di una spesa. */
export async function vociAllegati(
  percorsi: string[],
  data: string,
  descrizione: string,
): Promise<VoceAllegato[]> {
  const link = await linkScontrini(percorsi);
  return percorsi.map((p, n) => ({
    url: link[p] ?? null,
    immagine: eImmagine(p),
    nome: nomeFileScontrino(
      data,
      descrizione,
      estensione(p),
      percorsi.length > 1 ? n + 1 : undefined,
    ),
  }));
}
