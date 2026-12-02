import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { scaricaFoto } from "@/lib/scontrini";

/**
 * FOTO A TUTTO SCHERMO, con "Scarica" (sul telefono apre il foglio di
 * condivisione: Salva immagine / Salva su File) e, se servono, "Cambia" e
 * "Togli".
 */
export function FotoScontrino({
  url,
  nomeFile,
  onChiudi,
  onCambia,
  onTogli,
}: {
  url: string;
  nomeFile: string;
  onChiudi: () => void;
  onCambia?: ((f: File) => void) | undefined;
  onTogli?: (() => void) | undefined;
}) {
  const [scarico, setScarico] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onChiudi();
      }
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onChiudi]);

  const pulsante =
    "flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm text-white backdrop-blur hover:bg-white/25";

  return createPortal(
    <div
      data-overlay
      role="dialog"
      aria-label="Foto dello scontrino"
      className="fixed inset-0 z-[200] flex flex-col bg-black/90"
      onClick={onChiudi}
    >
      <div className="flex justify-end p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onChiudi} aria-label="Chiudi" className={pulsante}>
          <X size={18} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center px-3">
        <img
          src={url}
          alt="Scontrino"
          className="max-h-full max-w-full rounded-lg object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      <div
        className="flex flex-wrap justify-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={scarico}
          onClick={() => {
            setScarico(true);
            void scaricaFoto(url, nomeFile).then((ok) => {
              setScarico(false);
              if (!ok) toast.error("Download non riuscito, riprova");
            });
          }}
          className={pulsante}
        >
          <Download size={16} /> {scarico ? "Preparo…" : "Scarica"}
        </button>
        {onCambia && (
          <label className={`${pulsante} cursor-pointer`}>
            <RefreshCw size={16} /> Cambia
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onCambia(f);
                e.target.value = "";
              }}
            />
          </label>
        )}
        {onTogli && (
          <button type="button" onClick={onTogli} className={pulsante}>
            <Trash2 size={16} /> Togli
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
