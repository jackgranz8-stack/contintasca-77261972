import { useState } from "react";
import { Check, ExternalLink, Scale, TriangleAlert, X } from "lucide-react";
import { formatDay, todayISO } from "@/lib/format";
import { etichettaPreavviso, etichettaRipetizione } from "@/lib/scadenze";
import {
  VERIFICATA_IL,
  meseAnno,
  prossimaDataFissa,
  scadenzaBollo,
  scadenzaRevisione,
  type RegolaDiLegge,
} from "@/lib/scadenzeDiLegge";

export type ValoriLegge = {
  ogniMesi: number | null;
  preavviso: number;
  data: string | null;
  importo: number | null;
};

const MESI = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
];

const campoCls =
  "w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary";

/**
 * SCHEDA "SCADENZA DI LEGGE"
 * Compare nel modulo della scadenza quando il nome corrisponde a una voce
 * della tabella (lib/scadenzeDiLegge.ts). Mostra la regola con la fonte, aiuta
 * a calcolare la data quando serve e, con "Usa questa regola", compila
 * ripetizione, avviso, data e (se fisso) importo.
 */
export function SuggerimentoLegge({
  regola,
  daAI,
  onApplica,
  onChiudi,
}: {
  regola: RegolaDiLegge;
  /** Vero se la voce l'ha scelta l'AI (il nome non conteneva parole note). */
  daAI: boolean;
  onApplica: (v: ValoriLegge) => void;
  onChiudi: () => void;
}) {
  const oggi = todayISO();
  const [meseRevisione, setMeseRevisione] = useState("");
  const [maiFatta, setMaiFatta] = useState(false);
  const [meseBollo, setMeseBollo] = useState<number | null>(null);
  const [fascia, setFascia] = useState(0);
  const [applicata, setApplicata] = useState(false);

  const calcolo = regola.calcolo;
  const fasciaScelta = calcolo?.tipo === "eta" ? calcolo.fasce[fascia] : undefined;
  const ogniMesi = fasciaScelta ? fasciaScelta.ogniMesi : regola.ogniMesi;

  let data: string | null = null;
  if (calcolo?.tipo === "revisione") data = scadenzaRevisione(meseRevisione, maiFatta);
  if (calcolo?.tipo === "bollo" && meseBollo) data = scadenzaBollo(meseBollo, oggi);
  if (calcolo?.tipo === "date") data = prossimaDataFissa(calcolo.date, oggi);

  const applica = () => {
    onApplica({
      ogniMesi,
      preavviso: regola.preavviso,
      data,
      importo: regola.importo ?? null,
    });
    setApplicata(true);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Scale size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-muted-foreground">
            Scadenza di legge{daAI ? " · riconosciuta dall'AI" : ""}
          </p>
          <p className="text-sm font-semibold">{regola.titolo}</p>
        </div>
        <button
          type="button"
          onClick={onChiudi}
          aria-label="Nascondi il suggerimento"
          className="rounded-full p-1 text-muted-foreground hover:bg-surface-2"
        >
          <X size={14} />
        </button>
      </div>

      <p className="text-sm">{regola.regola}</p>
      {regola.dettagli && regola.dettagli.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
          {regola.dettagli.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}

      {calcolo?.tipo === "revisione" && (
        <div className="space-y-1.5">
          <label className="block text-xs text-muted-foreground" htmlFor="lg-revisione">
            {maiFatta ? "Mese di prima immatricolazione" : "Mese dell'ultima revisione"}
          </label>
          <input
            id="lg-revisione"
            type="month"
            value={meseRevisione}
            onChange={(e) => setMeseRevisione(e.target.value)}
            className={campoCls}
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={maiFatta}
              onChange={(e) => setMaiFatta(e.target.checked)}
            />
            Non l'ho mai fatta (veicolo con meno di 4 anni)
          </label>
        </div>
      )}

      {calcolo?.tipo === "bollo" && (
        <div className="space-y-1.5">
          <label className="block text-xs text-muted-foreground" htmlFor="lg-bollo">
            Mese di scadenza (sulla ricevuta dell'ultimo bollo)
          </label>
          <select
            id="lg-bollo"
            value={meseBollo ?? ""}
            onChange={(e) => setMeseBollo(e.target.value ? Number(e.target.value) : null)}
            className={campoCls}
          >
            <option value="">Scegli il mese</option>
            {MESI.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
      )}

      {calcolo?.tipo === "eta" && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Età al momento del rilascio o rinnovo</p>
          <div className="flex flex-wrap gap-1.5">
            {calcolo.fasce.map((f, i) => (
              <button
                key={f.etichetta}
                type="button"
                onClick={() => setFascia(i)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  i === fascia
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border text-muted-foreground"
                }`}
              >
                {f.etichetta}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {fasciaScelta?.nota ?? "Come data, metti quella di scadenza scritta sul documento."}
          </p>
        </div>
      )}

      {
        <p className="text-xs">
          {data && (
            <>
              <span className="text-muted-foreground">Scadenza: </span>
              <span className="font-semibold">{formatDay(data)}</span>
              {data < oggi && <span className="text-danger"> (già passata)</span>}
              {" · "}
            </>
          )}
          <span className="text-muted-foreground">
            {etichettaRipetizione(ogniMesi)} · avviso {etichettaPreavviso(regola.preavviso)}
          </span>
        </p>
      }

      {regola.daRicontrollare && (
        <p className="flex gap-1.5 text-[11px] text-warn">
          <TriangleAlert size={12} className="mt-0.5 shrink-0" />
          <span>Novità in arrivo: {regola.daRicontrollare}</span>
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={applica}
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
            applicata ? "bg-surface-2 text-primary" : "lime-fill"
          }`}
        >
          {applicata ? (
            <>
              <Check size={13} /> Applicata
            </>
          ) : (
            "Usa questa regola"
          )}
        </button>
        <p className="min-w-0 flex-1 text-[10px] leading-tight text-muted-foreground">
          Fonte:{" "}
          {regola.fonte.url ? (
            <a
              href={regola.fonte.url}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-dotted"
            >
              {regola.fonte.nome}
              <ExternalLink size={9} className="ml-0.5 inline" />
            </a>
          ) : (
            regola.fonte.nome
          )}{" "}
          · verificata a {meseAnno(VERIFICATA_IL)}. È un'indicazione: in caso di dubbio vale il
          documento o l'ente.
        </p>
      </div>
    </div>
  );
}
