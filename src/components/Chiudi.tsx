import { X } from "lucide-react";

/**
 * La X per chiudere: uguale in tutti i fogli e i pannelli dell'app.
 * `piccola` per i pannelli dentro una pagina (ricalcolo, filtri…).
 */
export function ChiudiX({
  onClick,
  piccola = false,
  etichetta = "Chiudi",
}: {
  onClick: () => void;
  piccola?: boolean;
  etichetta?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etichetta}
      title={etichetta}
      className={`flex shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted-foreground hover:text-foreground ${
        piccola ? "h-7 w-7" : "h-8 w-8"
      }`}
    >
      <X size={piccola ? 14 : 16} />
    </button>
  );
}

/** Titolo di un foglio con la X a destra. */
export function IntestazioneFoglio({
  titolo,
  onChiudi,
  className = "mb-4",
}: {
  titolo: string;
  onChiudi: () => void;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <h2 className="text-base font-semibold">{titolo}</h2>
      <ChiudiX onClick={onChiudi} />
    </div>
  );
}
