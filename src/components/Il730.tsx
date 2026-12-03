import { useEffect, useMemo, useState } from "react";
import { NumeroEuro } from "./NumeroEuro";
import {
  ChevronDown,
  ExternalLink,
  FileDown,
  FileText,
  Image as ImageIcon,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/lib/store";
import { eur, formatDay } from "@/lib/format";
import {
  DA_RICONTROLLARE_730,
  NOTA_TETTO_75K,
  VERIFICATA_IL_730,
  riepilogo730,
} from "@/lib/detrazioni730";
import { eImmagine, estensione, linkScontrini, nomeFileScontrino } from "@/lib/scontrini";
import type { Transaction } from "@/lib/types";
import { VisoreAllegati, type VoceAllegato } from "./VisoreAllegati";
import { export730 } from "@/lib/excel";

const meseAnno = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });

/**
 * IL TUO 730 (sezione del Profilo)
 * - quanto si potrebbe recuperare nell'anno, voce per voce, con gli avvisi
 *   (pagamenti in contanti, limiti);
 * - le spese col segno 730 e l'archivio delle foto degli scontrini;
 * - il file Excel da portare al CAF o al commercialista.
 * È una stima: il calcolo vero lo fa il 730.
 */
export function Il730() {
  const { state, account } = useApp();
  const annoCorrente = new Date().getFullYear();
  const [anno, setAnno] = useState(annoCorrente);
  const [aperta, setAperta] = useState<string | null>(null);
  const [link, setLink] = useState<Record<string, string>>({});

  const righe = useMemo(() => riepilogo730(state.transazioni, anno), [state.transazioni, anno]);
  const totaleDetrazione = righe.reduce((s, r) => s + r.detrazione, 0);
  const totaleSpese = righe.reduce((s, r) => s + r.totale, 0);
  const conFoto = useMemo(
    () =>
      state.transazioni
        .filter((t) => t.allegati?.length && t.data.startsWith(`${anno}-`))
        .sort((a, b) => (a.data < b.data ? 1 : -1)),
    [state.transazioni, anno],
  );

  useEffect(() => {
    if (!account || conFoto.length === 0) return;
    let attivo = true;
    void linkScontrini(conFoto.flatMap((t) => t.allegati ?? [])).then((m) => {
      if (attivo) setLink(m);
    });
    return () => {
      attivo = false;
    };
  }, [account, conFoto]);

  const nomeCategoria = (id: string) => state.categorie.find((c) => c.id === id)?.nome ?? "";

  // Visore degli allegati di una spesa (scarica foto e PDF).
  const [aperti, setAperti] = useState<VoceAllegato[] | null>(null);
  const apri = (t: Transaction) => {
    const lista = t.allegati ?? [];
    setAperti(
      lista.map((p, n) => ({
        url: link[p] ?? null,
        immagine: eImmagine(p),
        nome: nomeFileScontrino(
          t.data,
          t.nota,
          estensione(p),
          lista.length > 1 ? n + 1 : undefined,
        ),
      })),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[annoCorrente, annoCorrente - 1].map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAnno(a)}
            className={`rounded-full border px-3.5 py-1.5 text-xs ${
              a === anno
                ? "border-primary bg-surface-2 font-semibold"
                : "border-border text-muted-foreground"
            }`}
          >
            Spese {a}
          </button>
        ))}
      </div>

      <section className="card-surface p-4">
        <p className="text-xs text-muted-foreground">
          Spese {anno} · dichiarazione 730/{anno + 1}
        </p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">
          <NumeroEuro valore={totaleDetrazione} />
        </p>
        <p className="text-xs text-muted-foreground">
          di detrazione stimata su {eur(totaleSpese)} di spese segnate nel 730
        </p>
      </section>

      {righe.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Nessuna spesa segnata per il {anno}. Quando inserisci una spesa detraibile (farmacia,
          visita, veterinario, scuola…) l'app ti propone di aggiungerla al 730.
        </p>
      ) : (
        <section className="card-surface divide-y divide-border overflow-hidden">
          {righe.map((r) => {
            const espansa = aperta === r.voce.id;
            return (
              <div key={r.voce.id}>
                <button
                  type="button"
                  onClick={() => setAperta(espansa ? null : r.voce.id)}
                  aria-expanded={espansa}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{r.voce.titolo}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {r.spese.length} {r.spese.length === 1 ? "spesa" : "spese"} · {eur(r.totale)}
                      {r.voce.codice ? ` · ${r.voce.codice}` : ""}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold">{eur(r.detrazione)}</span>
                    <span className="block text-[10px] text-muted-foreground">detrazione</span>
                  </span>
                  <ChevronDown
                    size={15}
                    className={`shrink-0 text-muted-foreground transition-transform ${espansa ? "rotate-180" : ""}`}
                  />
                </button>
                {(r.nonValide > 0 || r.daVerificare > 0) && (
                  <p className="flex gap-1.5 px-4 pb-2 text-[11px] text-warn">
                    <TriangleAlert size={12} className="mt-0.5 shrink-0" />
                    {r.nonValide > 0
                      ? `${eur(r.nonValide)} pagati in contanti: non detraibili.`
                      : `${eur(r.daVerificare)} in contanti: valgono solo se farmaci, dispositivi medici o strutture pubbliche/convenzionate.`}
                  </p>
                )}
                {espansa && (
                  <div className="space-y-2 bg-surface-2/30 px-4 pb-3 pt-1">
                    <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                      {r.voce.note.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ul>
                    <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
                      {r.spese.map((t) => (
                        <li key={t.id} className="flex items-center gap-2 px-3 py-2 text-xs">
                          <span className="w-16 shrink-0 text-muted-foreground">
                            {formatDay(t.data)}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {t.nota || nomeCategoria(t.categoria)}
                            {t.tracciabile === false && (
                              <span className="ml-1.5 rounded bg-warn/15 px-1 text-[10px] text-warn">
                                contanti
                              </span>
                            )}
                          </span>
                          {t.allegati?.length ? (
                            <button
                              type="button"
                              onClick={() => apri(t)}
                              aria-label="Vedi gli allegati"
                              className="text-primary"
                            >
                              <ImageIcon size={14} />
                            </button>
                          ) : null}
                          <span className="font-medium">{eur(t.importo)}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href={r.voce.fonte.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-muted-foreground underline decoration-dotted"
                    >
                      Fonte: {r.voce.fonte.nome} <ExternalLink size={9} />
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {righe.length > 0 && (
        <button
          type="button"
          onClick={() =>
            void export730(righe, anno, state.categorie).then(
              () => toast.success("File Excel scaricato"),
              () => toast.error("Esportazione non riuscita"),
            )
          }
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border py-3 text-sm hover:border-primary"
        >
          <FileDown size={16} /> Esporta per il CAF (Excel)
        </button>
      )}

      <section>
        <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Archivio scontrini e fatture {anno}
        </h3>
        {!account ? (
          <p className="text-xs text-muted-foreground">
            Per salvare foto e file serve l'accesso con account.
          </p>
        ) : conFoto.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nessun allegato. Aggiungili dal foglio della spesa con la fotocamera.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 desk:grid-cols-4">
            {conFoto.map((t) => {
              const primo = t.allegati![0]!;
              const anteprima = eImmagine(primo) ? link[primo] : undefined;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => apri(t)}
                  className="relative overflow-hidden rounded-xl border border-border bg-surface text-left"
                >
                  {anteprima ? (
                    <img
                      src={anteprima}
                      alt={`Allegato ${t.nota}`}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <span className="flex aspect-square items-center justify-center text-muted-foreground">
                      {eImmagine(primo) ? <ImageIcon size={18} /> : <FileText size={18} />}
                    </span>
                  )}
                  {t.allegati!.length > 1 && (
                    <span className="absolute top-1.5 right-1.5 rounded-full bg-black/60 px-1.5 text-[10px] text-white">
                      {t.allegati!.length}
                    </span>
                  )}
                  <span className="block truncate px-2 py-1 text-[10px]">
                    {formatDay(t.data)} · {eur(t.importo)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {aperti && <VisoreAllegati voci={aperti} onChiudi={() => setAperti(null)} />}

      <div className="space-y-1.5 text-[11px] text-muted-foreground">
        <p>
          Stima indicativa al 19%, calcolata con limiti e franchigie di legge su un solo familiare:
          con più figli i limiti «per figlio» si moltiplicano. Il calcolo che vale è quello del 730.
        </p>
        <p>{NOTA_TETTO_75K}</p>
        <p>
          Regole verificate a {meseAnno(VERIFICATA_IL_730)}. {DA_RICONTROLLARE_730}
        </p>
      </div>
    </div>
  );
}
