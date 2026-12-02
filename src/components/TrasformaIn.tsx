import { toast } from "sonner";
import { CalendarClock, CalendarPlus, Repeat } from "lucide-react";
import { useApp } from "@/lib/store";
import { destinazioniPossibili, type Destinazione, type Rif } from "@/lib/trasforma";
import type { Scadenza } from "@/lib/types";

const VOCI: Record<Destinazione, { titolo: string; spiega: string; icon: typeof Repeat }> = {
  scadenza: {
    titolo: "Scadenza",
    spiega: "la segni tu come pagata, anche ogni mese",
    icon: CalendarClock,
  },
  ricorrente: {
    titolo: "Ricorrente",
    spiega: "si registra da sola a ogni scadenza",
    icon: Repeat,
  },
  programmata: {
    titolo: "Programmata",
    spiega: "una volta sola, alla prossima data",
    icon: CalendarPlus,
  },
};

const NOMI: Record<Destinazione, string> = {
  scadenza: "scadenza",
  ricorrente: "spesa ricorrente",
  programmata: "spesa programmata",
};

/**
 * "TRASFORMA IN": dentro le finestre di modifica di spese, ricorrenti e
 * scadenze. Un clic cambia il tipo (lib/trasforma.ts); poi chi la usa può
 * aprire subito la finestra del nuovo oggetto per ritoccarlo (onFatto).
 * Se nessuno lo fa, un avviso dice dove trovarlo.
 */
export function TrasformaIn({
  da,
  scadenza,
  onChiudi,
  onFatto,
  nota,
}: {
  da: Rif;
  /** Serve solo per le scadenze: una tantum non può diventare ricorrente. */
  scadenza?: Scadenza | null;
  onChiudi: () => void;
  onFatto?: ((nuovo: Rif) => void) | undefined;
  /** Riga di aiuto sotto i pulsanti. */
  nota?: string;
}) {
  const { trasforma } = useApp();
  const possibili = destinazioniPossibili(da.tipo, scadenza ?? undefined);

  const esegui = (verso: Destinazione) => {
    const nuovo = trasforma(da, verso);
    if (!nuovo) {
      toast.error("Non è stato possibile trasformarla");
      return;
    }
    onChiudi();
    if (onFatto) {
      toast.success(`Trasformata in ${NOMI[verso]}: controlla i dettagli`);
      // Lascia chiudere la finestra attuale prima di aprire la nuova.
      setTimeout(() => onFatto(nuovo), 350);
    } else {
      toast.success(`Trasformata in ${NOMI[verso]}. La trovi nella sezione Scadenze.`);
    }
  };

  return (
    <div className="rounded-2xl border border-dashed border-border p-3">
      <p className="mb-2 text-xs text-muted-foreground">Trasforma in</p>
      <div className="flex flex-wrap gap-2">
        {possibili.map((v) => {
          const Icon = VOCI[v].icon;
          return (
            <button
              key={v}
              type="button"
              onClick={() => esegui(v)}
              title={VOCI[v].spiega}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left hover:border-primary"
            >
              <Icon size={15} className="shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-xs font-medium">{VOCI[v].titolo}</span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  {VOCI[v].spiega}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {nota && <p className="mt-2 text-[11px] text-muted-foreground">{nota}</p>}
    </div>
  );
}
