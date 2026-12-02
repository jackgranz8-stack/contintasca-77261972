import { useEffect, useRef } from "react";
import { FileText, Image as ImageIcon } from "lucide-react";
import { TIPI_FILE } from "@/lib/scontrini";

/**
 * Piccolo menu "Foto / File" che compare toccando la fotocamera:
 * - Foto: fotocamera o galleria (sul telefono il sistema chiede quale);
 * - File: PDF o immagini da File / Documenti.
 * Si possono scegliere più elementi insieme.
 */
export function SceltaAllegato({
  onScelti,
  onChiudi,
  scuro = false,
  sopra = false,
}: {
  onScelti: (files: File[]) => void;
  onChiudi: () => void;
  /** Stile per il visore scuro. */
  scuro?: boolean;
  /** Si apre sopra il pulsante invece che sotto. */
  sopra?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fuori = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onChiudi();
    };
    // Al giro dopo: il tocco che ha aperto il menu non deve chiuderlo.
    const t = window.setTimeout(() => document.addEventListener("pointerdown", fuori), 0);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", fuori);
    };
  }, [onChiudi]);

  const voce = `flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm ${
    scuro ? "text-white hover:bg-white/10" : "hover:bg-surface-2"
  }`;
  const scegli = (lista: FileList | null) => {
    const files = lista ? Array.from(lista) : [];
    if (files.length) onScelti(files);
  };

  return (
    <div
      ref={ref}
      role="menu"
      className={`absolute right-0 z-20 w-44 overflow-hidden rounded-2xl border shadow-lg ${
        sopra ? "bottom-full mb-2" : "top-full mt-2"
      } ${scuro ? "border-white/15 bg-neutral-900" : "border-border bg-card"}`}
    >
      <label className={voce} role="menuitem">
        <ImageIcon size={16} /> Foto
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            scegli(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <label className={voce} role="menuitem">
        <FileText size={16} /> File
        <input
          type="file"
          accept={TIPI_FILE}
          multiple
          className="hidden"
          onChange={(e) => {
            scegli(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
