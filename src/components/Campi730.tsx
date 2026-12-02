import { useEffect, useMemo, useState } from "react";
import { Camera, FileText } from "lucide-react";
import { toast } from "sonner";
import { VOCI_730, proponi730, voce730 } from "@/lib/detrazioni730";
import {
  caricaAllegato,
  eImmagine,
  eliminaScontrino,
  estensione,
  linkScontrini,
  nomeFileScontrino,
} from "@/lib/scontrini";
import { useApp } from "@/lib/store";
import { SceltaAllegato } from "./SceltaAllegato";
import { ChiudiX } from "./Chiudi";
import { VisoreAllegati, type VoceAllegato } from "./VisoreAllegati";

type PropsAllegati = {
  /** Allegati già salvati (percorsi nell'archivio). */
  salvati: string[];
  /** Foto o file scelti ora, caricati al salvataggio. */
  nuovi: File[];
  onAggiungi: (files: File[]) => void;
  onTogliSalvato: (percorso: string) => void;
  onTogliNuovo: (indice: number) => void;
  puoCaricare: boolean;
};

type Props730 = {
  detrazione: string | null;
  onDetrazione: (id: string | null) => void;
  tracciabile: boolean;
  onTracciabile: (v: boolean) => void;
};

/**
 * 730 E ALLEGATI, nei moduli di spese, pagamenti e ricorrenti: due chip,
 * "730" tutta a sinistra e la fotocamera tutta a destra.
 *
 * - "730": spenta di base; un puntino dice che la spesa potrebbe andarci. Un
 *   tocco la accende con la voce proposta (o apre la scelta); accesa, un tocco
 *   apre i dettagli: voce, pagamento in contanti, togli.
 * - Fotocamera: chiede "Foto" o "File" (anche più di uno). Con allegati mostra
 *   la miniatura e quanti sono; un tocco li apre a tutto schermo (scarica,
 *   aggiungi, togli).
 */
export function Campi730({
  descrizione,
  nomeCategoria,
  data,
  ...p
}: {
  descrizione: string;
  nomeCategoria: string;
  /** Data della spesa, per il nome dei file scaricati. */
  data: string;
} & Props730 &
  PropsAllegati) {
  const [dettagli, setDettagli] = useState(false);
  const [scelta, setScelta] = useState(false);
  const [visore, setVisore] = useState(false);
  const proposta = useMemo(
    () => proponi730(descrizione, nomeCategoria),
    [descrizione, nomeCategoria],
  );
  const voce = voce730(p.detrazione);

  // Link per vedere gli allegati salvati e anteprime locali per quelli nuovi.
  const [link, setLink] = useState<Record<string, string>>({});
  const chiaveSalvati = p.salvati.join("|");
  useEffect(() => {
    if (p.salvati.length === 0) return;
    let attivo = true;
    void linkScontrini(p.salvati).then((m) => {
      if (attivo) setLink(m);
    });
    return () => {
      attivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- basta la lista
  }, [chiaveSalvati]);
  const anteprimeNuovi = useMemo(() => p.nuovi.map((f) => URL.createObjectURL(f)), [p.nuovi]);
  useEffect(() => () => anteprimeNuovi.forEach((u) => URL.revokeObjectURL(u)), [anteprimeNuovi]);

  const voci: VoceAllegato[] = [
    ...p.salvati.map((s, n) => ({
      url: link[s] ?? null,
      immagine: eImmagine(s),
      nome: nomeFileScontrino(data, descrizione, estensione(s), n + 1),
    })),
    ...p.nuovi.map((f, n) => ({
      url: anteprimeNuovi[n] ?? null,
      immagine: f.type.startsWith("image/"),
      nome: f.name,
    })),
  ];
  const numero = voci.length;
  const miniatura = voci.find((v) => v.immagine && v.url)?.url ?? null;
  const chip = "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs";

  const tocca730 = () => {
    if (!voce && proposta) {
      p.onDetrazione(proposta.id);
      return;
    }
    setDettagli((v) => !v);
  };

  const togli = (indice: number) => {
    if (indice < p.salvati.length) p.onTogliSalvato(p.salvati[indice]!);
    else p.onTogliNuovo(indice - p.salvati.length);
    if (numero <= 1) setVisore(false);
  };

  return (
    <div className="mb-3">
      <div className="flex items-center justify-between gap-2">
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

        {p.puoCaricare && (
          <div className="relative">
            <button
              type="button"
              onClick={() => (numero > 0 ? setVisore(true) : setScelta((v) => !v))}
              title={numero > 0 ? "Vedi gli allegati" : "Aggiungi foto o file"}
              aria-label={numero > 0 ? `Vedi gli allegati (${numero})` : "Aggiungi foto o file"}
              className={`${chip} text-muted-foreground ${
                numero > 0 ? "border-primary bg-surface-2 pl-1" : "border-border bg-surface"
              }`}
            >
              {numero === 0 ? (
                <Camera size={15} />
              ) : miniatura ? (
                <img src={miniatura} alt="" className="h-6 w-6 rounded-full object-cover" />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface">
                  <FileText size={13} />
                </span>
              )}
              {numero > 1 && <span className="font-semibold text-foreground">{numero}</span>}
            </button>
            {scelta && (
              <SceltaAllegato
                // Sopra la chip: sotto c'è il bordo del foglio, che la taglierebbe.
                sopra
                onScelti={(files) => {
                  setScelta(false);
                  p.onAggiungi(files);
                }}
                onChiudi={() => setScelta(false)}
              />
            )}
          </div>
        )}
      </div>

      {visore && numero > 0 && (
        <VisoreAllegati
          voci={voci}
          onChiudi={() => setVisore(false)}
          onTogli={togli}
          onAggiungi={p.onAggiungi}
        />
      )}

      {dettagli && (
        <div className="mt-2 space-y-2 rounded-2xl border border-border bg-surface p-3">
          <div className="flex items-start gap-2">
            <div className="flex flex-1 flex-wrap gap-1.5">
              {VOCI_730.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    p.onDetrazione(v.id);
                    if (!voce) setDettagli(false);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] ${
                    v.id === p.detrazione
                      ? "border-primary bg-surface-2 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {v.titolo}
                </button>
              ))}
            </div>
            <ChiudiX piccola onClick={() => setDettagli(false)} />
          </div>
          {voce && (
            <div className="flex items-center gap-2 border-t border-border pt-2 text-[11px]">
              <button
                type="button"
                onClick={() => p.onTracciabile(!p.tracciabile)}
                aria-pressed={!p.tracciabile}
                className={`rounded-full border px-2.5 py-1 ${
                  !p.tracciabile
                    ? "border-warn bg-warn/10 text-warn"
                    : "border-border text-muted-foreground"
                }`}
              >
                Pagata in contanti
              </button>
              <span className="min-w-0 flex-1 text-muted-foreground">
                {!p.tracciabile &&
                  (voce.tracciabilita === "eccezioni"
                    ? "Vale solo per farmaci e strutture pubbliche"
                    : "Così non è detraibile")}
              </span>
              <button
                type="button"
                onClick={() => {
                  p.onDetrazione(null);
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

type Iniziali = {
  detrazione?: string | null | undefined;
  tracciabile?: boolean | null | undefined;
  allegati?: string[] | undefined;
};

/**
 * Stato delle due chip. Dopo aver salvato l'oggetto si chiama
 * `salvaAllegati(chiave, collega)`: cancella gli allegati tolti, carica i
 * nuovi in sottofondo e passa a `collega` la lista aggiornata dei percorsi.
 */
export function useCampi730(iniziale?: Iniziali) {
  const { account } = useApp();
  const [detrazione, setDetrazione] = useState<string | null>(iniziale?.detrazione ?? null);
  const [tracciabile, setTracciabile] = useState(iniziale?.tracciabile ?? true);
  const [salvati, setSalvati] = useState<string[]>(iniziale?.allegati ?? []);
  const [originali, setOriginali] = useState<string[]>(iniziale?.allegati ?? []);
  const [nuovi, setNuovi] = useState<File[]>([]);

  /** Per i fogli che restano montati: riparte dai valori di un altro oggetto. */
  const reimposta = (v?: Iniziali | null) => {
    setDetrazione(v?.detrazione ?? null);
    setTracciabile(v?.tracciabile ?? true);
    setSalvati(v?.allegati ?? []);
    setOriginali(v?.allegati ?? []);
    setNuovi([]);
  };

  const valori = { detrazione, tracciabile: detrazione ? tracciabile : null };

  const salvaAllegati = (chiave: string, collega: (allegati: string[]) => void) => {
    const tolti = originali.filter((x) => !salvati.includes(x));
    for (const t of tolti) void eliminaScontrino(t);
    if (tolti.length) collega(salvati);
    if (nuovi.length === 0 || !account) return;
    const daCaricare = nuovi;
    const tenuti = salvati;
    void (async () => {
      const caricati: string[] = [];
      let falliti = 0;
      for (const f of daCaricare) {
        const percorso = await caricaAllegato(account.id, chiave, f);
        if (percorso) caricati.push(percorso);
        else falliti++;
      }
      if (caricati.length) collega([...tenuti, ...caricati]);
      if (falliti)
        toast.error(
          falliti === 1
            ? "Un allegato non è stato salvato (massimo 10 MB, foto o PDF)"
            : `${falliti} allegati non salvati (massimo 10 MB, foto o PDF)`,
        );
    })();
  };

  return {
    valori,
    salvaAllegati,
    reimposta,
    props: {
      detrazione,
      onDetrazione: (id: string | null) => {
        setDetrazione(id);
        if (id) setTracciabile(true);
      },
      tracciabile,
      onTracciabile: setTracciabile,
      salvati,
      nuovi,
      onAggiungi: (files: File[]) => setNuovi((v) => [...v, ...files]),
      onTogliSalvato: (percorso: string) => setSalvati((v) => v.filter((x) => x !== percorso)),
      onTogliNuovo: (indice: number) => setNuovi((v) => v.filter((_, n) => n !== indice)),
      puoCaricare: Boolean(account),
    } satisfies Props730 & PropsAllegati,
  };
}
