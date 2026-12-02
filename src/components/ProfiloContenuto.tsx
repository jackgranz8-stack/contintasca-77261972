import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  BellRing,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  FileSpreadsheet,
  Fingerprint,
  Home,
  LogIn,
  LogOut,
  Mic,
  Moon,
  Smartphone,
  Sun,
  TriangleAlert,
  Upload,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { eur, uid } from "@/lib/format";
import { useThemePreference, type ThemePreference } from "@/lib/theme";
import { HOUSING_OPTIONS, PALETTE } from "@/lib/types";
import { exportTemplate, exportTransactions, parseImportFile } from "@/lib/excel";
import { ConfirmPopup } from "./ConfirmPopup";
import { BottomSheet } from "./BottomSheet";
import {
  APP_CALENDARIO,
  appInOrdine,
  calendarioPreferito,
  salvaCalendarioPreferito,
  type AppCalendario,
} from "@/lib/calendario";
import { SiriWidget } from "./SiriWidget";
import { ProfiloSituazione } from "./ProfiloSituazione";
import { suggestBudgetsWithHistory } from "@/lib/budget-suggest";
import { disableFaceId, enrollFaceId, faceIdSupported, isFaceIdEnabled } from "@/lib/webauthn";
import { isApplePlatform } from "@/lib/platform";
import {
  disablePush,
  enablePush,
  isPushEnabled,
  pushSupported,
  sendPush,
  type SendPushResult,
} from "@/lib/push";

type Foglio = "nome" | "situazione" | "ricalcolo" | "aspetto" | "calendario" | "excel" | "siri";

/** La parola da scrivere per l'ultima conferma della reimpostazione. */
const PAROLA_RESET = "CANCELLA";

const TEMI: { id: ThemePreference; label: string; icon: typeof Moon }[] = [
  { id: "dark", label: "Scuro", icon: Moon },
  { id: "light", label: "Chiaro", icon: Sun },
  { id: "system", label: "Automatico", icon: Smartphone },
];

/** Un gruppo di righe con il suo titoletto, come in Impostazioni di iPhone. */
function Gruppo({ titolo, children }: { titolo?: string; children: ReactNode }) {
  return (
    <section>
      {titolo && (
        <h2 className="mb-1.5 px-4 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {titolo}
        </h2>
      )}
      <div className="card-surface divide-y divide-border overflow-hidden p-0">{children}</div>
    </section>
  );
}

/**
 * Una riga: icona colorata, etichetta, valore attuale a destra e freccia (o
 * un interruttore). Tutta la riga è toccabile.
 */
function Riga({
  icon: Icon,
  colore,
  etichetta,
  valore,
  onClick,
  destra,
  disabled,
}: {
  icon: LucideIcon;
  colore: string;
  etichetta: string;
  valore?: string | undefined;
  onClick?: (() => void) | undefined;
  destra?: ReactNode;
  disabled?: boolean | undefined;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/50 disabled:opacity-60"
    >
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
        style={{ backgroundColor: `${colore}26`, color: colore }}
      >
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">{etichetta}</span>
      {valore && (
        <span className="max-w-[45%] truncate text-xs text-muted-foreground">{valore}</span>
      )}
      {destra ?? <ChevronRight size={16} className="shrink-0 text-muted-foreground" />}
    </button>
  );
}

/** Interruttore stile iOS (solo grafica: il clic lo gestisce la riga). */
function Interruttore({ acceso }: { acceso: boolean }) {
  return (
    <span
      aria-hidden
      className={`h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors ${acceso ? "lime-fill" : "bg-surface-2"}`}
    >
      <span
        className={`block h-5 w-5 rounded-full bg-background shadow-sm transition-transform ${acceso ? "translate-x-4" : ""}`}
      />
    </span>
  );
}

/**
 * Il contenuto del Profilo. Usato dalla pagina /profilo (computer, link
 * diretti) e dalla bolla del profilo sul telefono (components/ProfiloBolla).
 */
export function ProfiloContenuto() {
  const { state, update, reset, account, syncing, signOut } = useApp();
  const navigate = useNavigate();
  const [nome, setNome] = useState(state.profilo.nome);
  const [confermaEsci, setConfermaEsci] = useState(false);
  const [confermaReset, setConfermaReset] = useState(false);
  const [ricalcoloAperto, setRicalcoloAperto] = useState(false);
  /* Il foglio aperto (i dettagli di una riga), uno alla volta. */
  const [foglio, setFoglio] = useState<Foglio | null>(null);
  const [calendario, setCalendario] = useState<AppCalendario | null>(() => calendarioPreferito());
  /* Tendina "Esci" in fondo, e dentro "Altro" con la reimpostazione. */
  const [esciAperto, setEsciAperto] = useState(false);
  const [altroAperto, setAltroAperto] = useState(false);
  /* Reimposta: due conferme in più dopo il pulsante (popup + parola da scrivere). */
  const [resetUltima, setResetUltima] = useState(false);
  const [parolaReset, setParolaReset] = useState("");
  const budgetAttuale = state.categorie.reduce((a, c) => a + c.budget, 0);
  const [nuovoTotale, setNuovoTotale] = useState(String(budgetAttuale));
  const [faceIdOn, setFaceIdOn] = useState(false);
  const [faceIdBusy, setFaceIdBusy] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [tema, setTema] = useThemePreference();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (account) setFaceIdOn(isFaceIdEnabled(account.id));
    void isPushEnabled().then(setPushOn);
  }, [account]);

  const togglePush = async () => {
    if (!account) return;
    setPushBusy(true);
    if (pushOn) {
      await disablePush(account.id);
      setPushOn(false);
      toast.success("Notifiche disattivate");
    } else {
      const ok = await enablePush(account.id);
      if (ok) {
        setPushOn(true);
        toast.success("Notifiche attivate");
      } else {
        toast.error("Permesso negato o non supportato su questo dispositivo");
      }
    }
    setPushBusy(false);
  };

  const toggleFaceId = async () => {
    if (!account) return;
    setFaceIdBusy(true);
    const apple = isApplePlatform();
    const soggetto = apple ? "Face ID" : "L'autenticazione biometrica";
    const desinenza = apple ? "o" : "a";
    if (faceIdOn) {
      disableFaceId(account.id);
      setFaceIdOn(false);
      toast.success(`${soggetto} disattivat${desinenza}`);
    } else {
      const ok = await enrollFaceId(account.id, account.email ?? "");
      if (ok) {
        setFaceIdOn(true);
        toast.success(`${soggetto} attivat${desinenza}: da ora ti servirà per aprire l'app`);
      } else {
        toast.error(
          `Non riesco ad attivare ${apple ? "Face ID" : "l'autenticazione biometrica"} su questo dispositivo`,
        );
      }
    }
    setFaceIdBusy(false);
  };

  const salvaNome = () => {
    update((s) => ({ ...s, profilo: { ...s.profilo, nome: nome.trim() } }));
    toast.success("Nome aggiornato");
  };

  const ricalcolaBudget = () => {
    const totale = parseFloat(nuovoTotale.replace(",", "."));
    if (!(totale > 0)) {
      toast.error("Inserisci un totale valido");
      return;
    }
    const draft = state.categorie.map((c) => ({ ...c, attiva: true }));
    const proposte = suggestBudgetsWithHistory(
      draft,
      totale,
      state.profilo.abitazione,
      state.profilo.auto,
      state.profilo.persone,
      state.transazioni,
    );
    update((s) => ({
      ...s,
      categorie: s.categorie.map((c) => {
        const p = proposte.find((x) => x.id === c.id);
        return p ? { ...c, budget: p.budget } : c;
      }),
    }));
    setRicalcoloAperto(false);
    toast.success("Budget ridistribuito in base a preferenze e spese passate");
  };

  const importa = async (file: File) => {
    try {
      const res = await parseImportFile(file, state.categorie);
      if (res.righeValide.length === 0) {
        toast.error("Nessuna riga valida trovata nel file");
        return;
      }
      update((s) => {
        const categorie = [...s.categorie];
        for (const nomeCat of res.nuoveCategorie) {
          if (!categorie.some((c) => c.nome.toLowerCase() === nomeCat.toLowerCase())) {
            categorie.push({
              id: uid(),
              nome: nomeCat,
              icona: "cart",
              colore: PALETTE[categorie.length % PALETTE.length] ?? "#8CE562",
              budget: 0,
            });
          }
        }
        const transazioni = [...s.transazioni];
        for (const r of res.righeValide) {
          const cat = categorie.find((c) => c.nome.toLowerCase() === r.categoria.toLowerCase());
          if (!cat) continue;
          transazioni.push({
            id: uid(),
            importo: r.importo,
            categoria: cat.id,
            data: r.data,
            nota: r.nota,
          });
        }
        return { ...s, categorie, transazioni };
      });
      toast.success(
        `${res.righeValide.length} spese importate${res.scartate ? `, ${res.scartate} righe ignorate` : ""}`,
      );
    } catch {
      toast.error("File non leggibile");
    }
  };

  const p = state.profilo;
  const iniziale = (p.nome.trim().charAt(0) || "?").toUpperCase();
  const situazione = [
    HOUSING_OPTIONS.find((h) => h.id === p.abitazione)?.label,
    p.auto ? "auto" : null,
    `${p.persone} ${p.persone === 1 ? "persona" : "persone"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const temaAttuale = TEMI.find((t) => t.id === tema)?.label ?? "Automatico";
  const titoli: Record<Foglio, string> = {
    nome: "Il tuo nome",
    situazione: "La tua situazione",
    ricalcolo: "Ricalcola budget",
    aspetto: "Aspetto",
    calendario: "Calendario",
    excel: "Excel",
    siri: "Siri e widget",
  };

  /* ---------- intestazione: chi sei ---------- */
  const intestazione = (
    <section className="card-surface flex items-center gap-3 p-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-2 text-lg font-semibold text-primary">
        {iniziale}
      </span>
      <button
        type="button"
        onClick={() => {
          setNome(p.nome);
          setFoglio("nome");
        }}
        className="min-w-0 flex-1 text-left"
      >
        <p className="truncate text-base font-semibold">
          {p.nome.trim() || "Aggiungi il tuo nome"}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {account
            ? `${account.email ?? "Account collegato"} · ${syncing ? "sincronizzazione…" : "sincronizzato"}`
            : "Non hai effettuato l'accesso"}
        </p>
      </button>
      {!account && (
        <button
          type="button"
          onClick={() => void navigate({ to: "/auth" })}
          className="lime-fill flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
        >
          <LogIn size={14} /> Accedi
        </button>
      )}
    </section>
  );

  /* ---------- gruppi ---------- */
  const gruppoSituazione = (
    <Gruppo titolo="La tua situazione">
      <Riga
        icon={Home}
        colore="#62D5E5"
        etichetta="Casa, auto, famiglia"
        valore={situazione}
        onClick={() => setFoglio("situazione")}
      />
      <Riga
        icon={Wallet}
        colore="#8CE562"
        etichetta="Ricalcola budget"
        valore={eur(budgetAttuale)}
        onClick={() => {
          setNuovoTotale(String(budgetAttuale));
          setFoglio("ricalcolo");
        }}
      />
    </Gruppo>
  );

  const gruppoApp = (
    <Gruppo titolo="App">
      <Riga
        icon={Moon}
        colore="#B98CE5"
        etichetta="Aspetto"
        valore={temaAttuale}
        onClick={() => setFoglio("aspetto")}
      />
      <Riga
        icon={CalendarPlus}
        colore="#E57B6E"
        etichetta="Calendario per le scadenze"
        valore={APP_CALENDARIO.find((a) => a.id === calendario)?.nome ?? "Chiedi ogni volta"}
        onClick={() => setFoglio("calendario")}
      />
      {account && pushSupported() && (
        <Riga
          icon={BellRing}
          colore="#E5C462"
          etichetta="Notifiche"
          valore={pushOn ? undefined : "Avvisi sul ritmo di spesa"}
          onClick={() => void togglePush()}
          disabled={pushBusy}
          destra={<Interruttore acceso={pushOn} />}
        />
      )}
      {account && pushSupported() && pushOn && (
        <button
          type="button"
          onClick={() => {
            void (async () => {
              const res: SendPushResult = await sendPush(
                "Conti in Tasca",
                "Le notifiche funzionano correttamente.",
              );
              if (res.ok)
                toast.success(
                  res.sent === 1
                    ? "Notifica inviata a 1 dispositivo"
                    : `Notifica inviata a ${res.sent} dispositivi`,
                );
              else toast.error(`Invio non riuscito: ${res.reason}`);
            })();
          }}
          className="w-full px-4 py-2.5 pl-[60px] text-left text-xs text-primary hover:bg-surface-2/50"
        >
          Invia notifica di prova
        </button>
      )}
      {account && faceIdSupported() && (
        <Riga
          icon={Fingerprint}
          colore="#62E5A8"
          etichetta={isApplePlatform() ? "Face ID" : "Sblocco biometrico"}
          valore={faceIdOn ? undefined : "Solo su questo dispositivo"}
          onClick={() => void toggleFaceId()}
          disabled={faceIdBusy}
          destra={<Interruttore acceso={faceIdOn} />}
        />
      )}
    </Gruppo>
  );

  const gruppoDati = (
    <Gruppo titolo="Dati">
      <Riga
        icon={FileSpreadsheet}
        colore="#8CE562"
        etichetta="Excel: esporta e importa"
        onClick={() => setFoglio("excel")}
      />
      <Riga
        icon={Mic}
        colore="#E56287"
        etichetta="Siri e widget"
        onClick={() => setFoglio("siri")}
      />
    </Gruppo>
  );

  /*
   * ESCI, a tendina. Dentro: "Esci dall'app" (una conferma, come prima) e
   * "Altro", che apre la reimpostazione: è l'azione più pericolosa dell'app,
   * quindi dopo il pulsante servono altre DUE conferme (un avviso e poi la
   * parola CANCELLA da scrivere).
   */
  const gruppoEsci = (
    <section className="card-surface overflow-hidden p-0">
      <button
        type="button"
        onClick={() => {
          setEsciAperto((v) => !v);
          setAltroAperto(false);
        }}
        aria-expanded={esciAperto}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/50"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-danger/15 text-danger">
          <LogOut size={16} />
        </span>
        <span className="flex-1 text-sm font-medium text-danger">{account ? "Esci" : "Altro"}</span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted-foreground transition-transform ${esciAperto ? "rotate-180" : ""}`}
        />
      </button>
      {esciAperto && (
        <div className="divide-y divide-border border-t border-border">
          {account && (
            <button
              type="button"
              onClick={() => setConfermaEsci(true)}
              className="w-full px-4 py-3 pl-[60px] text-left text-sm text-danger hover:bg-surface-2/50"
            >
              Esci dall&apos;app
            </button>
          )}
          {account && (
            <button
              type="button"
              onClick={() => setAltroAperto((v) => !v)}
              aria-expanded={altroAperto}
              className="flex w-full items-center px-4 py-3 pl-[60px] text-left text-sm text-muted-foreground hover:bg-surface-2/50"
            >
              <span className="flex-1">Altro</span>
              <ChevronDown
                size={15}
                className={`transition-transform ${altroAperto ? "rotate-180" : ""}`}
              />
            </button>
          )}
          {(altroAperto || !account) && (
            <div className="px-4 py-3 pl-[60px]">
              <p className="text-xs text-muted-foreground">
                Cancella spese, categorie, ricorrenti, scadenze e profilo dal tuo account. Non si
                può annullare.
              </p>
              <button
                type="button"
                onClick={() => setConfermaReset(true)}
                className="mt-2 rounded-xl border border-destructive px-3 py-2 text-xs font-medium text-destructive"
              >
                Reimposta app
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );

  /* ---------- contenuto dei fogli ---------- */
  const contenutoFoglio = (f: Foglio) => {
    if (f === "nome")
      return (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            salvaNome();
            setFoglio(null);
          }}
        >
          <input
            autoFocus
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Il tuo nome"
            className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="lime-fill w-full rounded-xl py-2.5 text-sm font-semibold"
          >
            Salva
          </button>
        </form>
      );
    if (f === "situazione") return <ProfiloSituazione incorporato />;
    if (f === "siri") return <SiriWidget incorporato />;
    if (f === "calendario")
      return (
        <div>
          <p className="mb-4 text-xs text-muted-foreground">
            Dove mettere una scadenza quando tocchi «Aggiungi al calendario». Vale per questo
            dispositivo.
          </p>
          <div className="overflow-hidden rounded-2xl border border-border">
            {[...appInOrdine(), { id: null, nome: "Chiedi ogni volta", nota: "" }].map((a) => (
              <button
                key={a.id ?? "chiedi"}
                type="button"
                onClick={() => {
                  salvaCalendarioPreferito(a.id);
                  setCalendario(a.id);
                }}
                className="flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-surface-2"
              >
                <span className="flex-1">
                  <span className="block text-sm">{a.nome}</span>
                  {a.nota && (
                    <span className="block text-[11px] text-muted-foreground">{a.nota}</span>
                  )}
                </span>
                {calendario === a.id && <Check size={15} className="text-primary" />}
              </button>
            ))}
          </div>
        </div>
      );
    if (f === "aspetto")
      return (
        <div className="grid grid-cols-3 gap-2">
          {TEMI.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTema(id)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-4 text-xs ${
                tema === id
                  ? "border-primary bg-surface-2 text-foreground"
                  : "border-border bg-surface text-muted-foreground"
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
      );
    if (f === "ricalcolo")
      return (
        <div>
          <p className="mb-4 text-xs text-muted-foreground">
            Ridistribuisce il budget tra le categorie in base alla tua situazione e a quanto hai
            speso davvero negli ultimi mesi. Puoi sempre ritoccarlo da Budget.
          </p>
          <label className="mb-1 block text-xs text-muted-foreground">Nuovo totale budget</label>
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3">
            <input
              type="number"
              inputMode="decimal"
              value={nuovoTotale}
              onChange={(e) => setNuovoTotale(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="w-full bg-transparent text-lg font-semibold outline-none"
            />
            <span className="text-sm text-muted-foreground">€</span>
          </div>
          <button
            onClick={() => {
              ricalcolaBudget();
              setFoglio(null);
            }}
            className="lime-fill w-full rounded-xl py-2.5 text-sm font-semibold"
          >
            Ricalcola budget
          </button>
        </div>
      );
    // excel
    return (
      <div className="space-y-2">
        <button
          onClick={() => {
            void (async () => {
              const n = await exportTransactions(state.transazioni, state.categorie);
              toast.success(`${n} transazioni esportate`);
            })();
          }}
          className="flex w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm"
        >
          <Download size={16} className="text-primary" /> Esporta tutte le transazioni
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          className="flex w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm"
        >
          <Upload size={16} className="text-primary" /> Importa da file .xlsx
        </button>
        <button
          onClick={() => {
            void (async () => {
              await exportTemplate();
              toast.success("Modello scaricato");
            })();
          }}
          className="flex w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm"
        >
          <FileDown size={16} className="text-primary" /> Scarica modello vuoto
        </button>
        <p className="pt-1 text-[11px] text-muted-foreground">
          Colonne richieste: Data, Categoria, Importo, Nota. Le righe non valide vengono ignorate.
        </p>
      </div>
    );
  };

  /*
   * DISPOSIZIONE (come Impostazioni di iPhone)
   * In alto chi sei; poi gruppi di righe brevi dalle cose più usate alle più
   * rare: la tua situazione, l'app, i dati; in fondo "Esci" a tendina.
   * I dettagli si aprono in un foglio. Su computer: due colonne.
   */
  return (
    <div className="space-y-5">
      {/* pr-12 sul telefono: in alto a destra c'è la X della bolla. */}
      <h1 className="pr-12 text-2xl font-semibold tracking-tight desk:pr-0">Profilo</h1>
      {intestazione}
      <div className="space-y-5 desk:grid desk:grid-cols-2 desk:items-start desk:gap-5 desk:space-y-0">
        <div className="space-y-5">
          {gruppoSituazione}
          {gruppoApp}
        </div>
        <div className="space-y-5">
          {gruppoDati}
          {gruppoEsci}
          <p className="pb-2 text-center text-[11px] text-muted-foreground">
            Conti in Tasca · i dati sono legati al tuo account e disponibili su ogni dispositivo
          </p>
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importa(f);
          e.target.value = "";
        }}
      />

      <BottomSheet open={foglio !== null} onClose={() => setFoglio(null)}>
        {foglio && (
          <div className="px-1 pb-2">
            <h2 className="mb-4 text-base font-semibold">{titoli[foglio]}</h2>
            {contenutoFoglio(foglio)}
          </div>
        )}
      </BottomSheet>

      <ConfirmPopup
        open={confermaEsci}
        onClose={() => setConfermaEsci(false)}
        title="Sei sicuro di voler uscire?"
        description="Dovrai accedere di nuovo per ritrovare le tue spese sincronizzate."
        confirmLabel="Esci"
        onConfirm={() => {
          setConfermaEsci(false);
          void signOut();
          toast.success("Disconnesso");
        }}
      />

      {/* Reimposta, conferma 1 di 2 */}
      <ConfirmPopup
        open={confermaReset}
        onClose={() => setConfermaReset(false)}
        title="Reimpostare l'app?"
        description="Verranno cancellati DEFINITIVAMENTE spese, categorie, ricorrenti, scadenze e profilo dal tuo account."
        confirmLabel="Continua"
        onConfirm={() => {
          setConfermaReset(false);
          setParolaReset("");
          setResetUltima(true);
        }}
      />

      {/* Reimposta, conferma 2 di 2: scrivere la parola */}
      <BottomSheet open={resetUltima} onClose={() => setResetUltima(false)}>
        <form
          className="space-y-4 px-1 pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (parolaReset.trim().toUpperCase() !== PAROLA_RESET) return;
            setResetUltima(false);
            setEsciAperto(false);
            setAltroAperto(false);
            reset();
            toast.success("App reimpostata");
          }}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger/15 text-danger">
              <TriangleAlert size={20} />
            </span>
            <div>
              <h2 className="text-base font-semibold">Ultima conferma</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Non si potrà tornare indietro. Per confermare scrivi{" "}
                <span className="font-semibold text-foreground">{PAROLA_RESET}</span> qui sotto.
              </p>
            </div>
          </div>
          <input
            autoFocus
            value={parolaReset}
            onChange={(e) => setParolaReset(e.target.value)}
            placeholder={PAROLA_RESET}
            autoCapitalize="characters"
            autoComplete="off"
            className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base tracking-widest outline-none focus:border-destructive"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setResetUltima(false)}
              className="flex-1 rounded-xl bg-surface-2 py-2.5 text-sm font-medium"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={parolaReset.trim().toUpperCase() !== PAROLA_RESET}
              className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-semibold text-destructive-foreground disabled:opacity-40"
            >
              Reimposta tutto
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
