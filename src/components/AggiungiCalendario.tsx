import { useState } from "react";
import { toast } from "sonner";
import { CalendarPlus, Check, ChevronDown } from "lucide-react";
import {
  APP_CALENDARIO,
  apriNelCalendario,
  appInOrdine,
  calendarioPreferito,
  eventoDa,
  salvaCalendarioPreferito,
  type AppCalendario,
} from "@/lib/calendario";
import type { EventoCalendario, Scadenza } from "@/lib/types";

/**
 * PULSANTE "+ CALENDARIO"
 * Un tocco usa il calendario scelto l'ultima volta; la freccia (o il primo
 * utilizzo) mostra le tre app, con quella del dispositivo per prima.
 */
export function AggiungiCalendario({
  prepara,
  onAggiunto,
  etichetta = "Aggiungi al calendario",
  evidenziato = false,
}: {
  /** Chiamata al tocco: restituisce la scadenza da mettere (già salvata) o null. */
  prepara: () => Scadenza | null;
  onAggiunto: (s: Scadenza, evento: EventoCalendario) => void;
  etichetta?: string;
  /** Vero quando il calendario è da aggiornare: pulsante pieno. */
  evidenziato?: boolean;
}) {
  const [preferito, setPreferito] = useState<AppCalendario | null>(() => calendarioPreferito());
  const [scelta, setScelta] = useState(false);
  const nomePreferito = APP_CALENDARIO.find((a) => a.id === preferito)?.nome;

  const aggiungi = (app: AppCalendario) => {
    const s = prepara();
    if (!s) return;
    const evento = eventoDa(s);
    apriNelCalendario(s, app, evento.versione);
    onAggiunto(s, evento);
    setScelta(false);
    toast.success(
      app === "google"
        ? "Evento aperto in Google Calendar: salvalo lì"
        : "Evento pronto: confermalo nel calendario",
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => (preferito ? aggiungi(preferito) : setScelta((v) => !v))}
          className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-2.5 text-sm font-medium ${
            evidenziato
              ? "bg-warn/15 text-warn hover:bg-warn/25"
              : "border border-border text-foreground hover:border-primary"
          }`}
        >
          <CalendarPlus size={16} />
          <span>{etichetta}</span>
          {nomePreferito && (
            <span className="text-xs font-normal text-muted-foreground">· {nomePreferito}</span>
          )}
        </button>
        {preferito && (
          <button
            type="button"
            onClick={() => setScelta((v) => !v)}
            aria-label="Scegli un altro calendario"
            aria-expanded={scelta}
            title="Scegli un altro calendario"
            className="flex w-11 items-center justify-center rounded-2xl border border-border text-muted-foreground hover:border-primary"
          >
            <ChevronDown
              size={16}
              className={`transition-transform ${scelta ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>

      {scelta && (
        <div className="overflow-hidden rounded-2xl border border-border">
          {appInOrdine().map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                salvaCalendarioPreferito(a.id);
                setPreferito(a.id);
                aggiungi(a.id);
              }}
              className="flex w-full items-center gap-3 border-b border-border px-4 py-2.5 text-left last:border-b-0 hover:bg-surface-2"
            >
              <span className="flex-1">
                <span className="block text-sm">{a.nome}</span>
                <span className="block text-[11px] text-muted-foreground">{a.nota}</span>
              </span>
              {a.id === preferito && <Check size={15} className="text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
