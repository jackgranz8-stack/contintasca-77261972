import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useApp } from "@/lib/store";
import { isFaceIdEnabled } from "@/lib/webauthn";
import { applyTheme, getStoredTheme } from "@/lib/theme";
import { segnalaPresenza } from "@/lib/presenza";
import { Onboarding } from "./Onboarding";
import { BottomNav } from "./BottomNav";
import { SideNav } from "./SideNav";
import { ProfiloBolla } from "./ProfiloBolla";
import { TitoloCompatto } from "./TitoloCompatto";
import { TiraPerAggiornare } from "./TiraPerAggiornare";
import { AddExpenseModal } from "./AddExpenseModal";
import { FaceIdGate } from "./FaceIdGate";
import { Apertura, aperturaPrevista } from "./Apertura";

const UiContext = createContext<{ openAdd: () => void }>({ openAdd: () => {} });
export const useUi = () => useContext(UiContext);

export function AppShell({ children }: { children: ReactNode }) {
  const { loaded, account } = useApp();
  // Apertura (bolla + contatore): una volta per apertura dell'app, non sulle
  // pagine di accesso.
  // Si decide sul dispositivo (non nel rendering lato server), prima che lo
  // schermo venga disegnato.
  const [apertura, setApertura] = useState(false);
  useLayoutEffect(() => {
    if (aperturaPrevista()) setApertura(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo all'avvio
  }, []);
  // Senza account (si va alla pagina di accesso) l'apertura non serve.
  useEffect(() => {
    if (loaded && !account) setApertura(false);
  }, [loaded, account]);
  return (
    <>
      <AppShellInterno>{children}</AppShellInterno>
      {apertura && <Apertura pronta={loaded && !!account} onFine={() => setApertura(false)} />}
    </>
  );
}

function AppShellInterno({ children }: { children: ReactNode }) {
  const { state, loaded, loadError, retryLoad, account, syncing, offlinePending } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const primerRef = useRef<HTMLInputElement | null>(null);

  /*
   * Apre "Nuova spesa" con la tastiera già alzata.
   *
   * Su iPhone la tastiera si apre solo se il fuoco viene dato a un campo
   * DENTRO il gesto del dito. Il foglio però compare dopo, e in quel momento
   * il campo importo non esiste ancora nella pagina: metterlo a fuoco più
   * tardi darebbe il cursore ma non la tastiera.
   *
   * Si usa quindi un campo invisibile sempre presente ("preparatore"): lo si
   * mette a fuoco subito, nello stesso istante del tocco, e la tastiera si
   * apre. Quando poi il foglio è pronto, il fuoco passa al campo importo — e
   * il passaggio da un campo all'altro a tastiera già aperta è consentito,
   * quindi la tastiera resta su senza sfarfallare.
   */
  const apriAggiungi = () => {
    primerRef.current?.focus();
    setAddOpen(true);
  };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const isAuthRoute = pathname.startsWith("/auth") || pathname.startsWith("/reset-password");
  const paginaLarga =
    pathname === "/" || pathname.startsWith("/storico") || pathname.startsWith("/scadenze");

  const [bannerVisible, setBannerVisible] = useState(offlinePending);
  const [bannerIn, setBannerIn] = useState(false);

  useEffect(() => {
    if (offlinePending) {
      setBannerVisible(true);
      const raf = requestAnimationFrame(() => setBannerIn(true));
      return () => cancelAnimationFrame(raf);
    }
    setBannerIn(false);
    const t = window.setTimeout(() => setBannerVisible(false), 300);
    return () => window.clearTimeout(t);
  }, [offlinePending]);

  /*
   * Registra il service worker (public/sw.js), che è quello che rende l'app
   * utilizzabile anche senza rete: tiene in memoria sul telefono la
   * schermata e i file dell'app, così all'apertura successiva partono da
   * lì invece che dalla connessione.
   *
   * Prima veniva registrato SOLO se si attivavano le notifiche push: chi non
   * le usava non aveva alcuna copia offline. Ora parte sempre, appena l'app
   * si apre. La registrazione è la stessa ("/sw.js"), quindi le notifiche
   * continuano a funzionare esattamente come prima.
   */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    // Non blocca né rallenta l'avvio: se fallisce, l'app funziona comunque
    // normalmente, solo senza copia offline.
    void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  /*
   * Segna l'ultima apertura dell'app, che è ciò su cui si basa il promemoria
   * "non ti fai vedere da due giorni". Si registra all'avvio e ogni volta che
   * l'app torna in primo piano (su iPhone l'app non viene chiusa davvero: si
   * passa ad altro e si torna, quindi senza questo secondo aggancio la data
   * resterebbe ferma per giorni pur usandola). La funzione si limita da sola
   * a una scrittura all'ora.
   */
  useEffect(() => {
    if (!account) return;
    void segnalaPresenza(account.id);
    const alRitorno = () => {
      if (document.visibilityState === "visible") void segnalaPresenza(account.id);
    };
    document.addEventListener("visibilitychange", alRitorno);
    return () => document.removeEventListener("visibilitychange", alRitorno);
  }, [account]);

  /*
   * SCORCIATOIE DA TASTIERA (pensate per il computer, innocue sul telefono)
   *
   * - N (o +): nuova spesa;
   * - 1–5: Home, Storico, Budget, Scadenze, Profilo.
   *
   * Non scattano mentre si scrive in un campo, con Ctrl/Cmd/Alt premuti
   * (così Cmd+N del browser resta suo) o quando è già aperta una finestra
   * (tendina o conferma, marcate con data-overlay).
   */
  const appPronta = loaded && !!account && state.profilo.onboardingCompletato && !isAuthRoute;
  useEffect(() => {
    if (!appPronta) return;
    const sezioni: Record<string, string> = {
      "1": "/",
      "2": "/storico",
      "3": "/budget",
      "4": "/scadenze",
      "5": "/profilo",
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector("[data-overlay]")) return;
      if (e.key === "n" || e.key === "N" || e.key === "+") {
        e.preventDefault();
        setAddOpen(true);
        return;
      }
      const dest = sezioni[e.key];
      if (dest) {
        e.preventDefault();
        void navigate({ to: dest });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [appPronta, navigate]);

  // Senza account si accede prima di tutto: nessun onboarding, nessun dato.
  useEffect(() => {
    if (loaded && !account && !isAuthRoute) void navigate({ to: "/auth", replace: true });
  }, [loaded, account, isAuthRoute, navigate]);

  // Applica subito il tema salvato (la classe è già impostata dallo script inline
  // in __root.tsx contro il "flash"; qui sincronizziamo anche la tinta della status
  // bar) e resta in ascolto dei cambi di tema del telefono mentre si è su "Automatico".
  useEffect(() => {
    applyTheme(getStoredTheme());
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (getStoredTheme() === "system") applyTheme("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // La pagina di accesso ha un layout autonomo (nessun onboarding, nessuna nav).
  if (isAuthRoute) return <>{children}</>;

  // Durante il caricamento la schermata è vuota: sopra c'è l'apertura
  // (components/Apertura.tsx), oppure, alle aperture successive, un attimo
  // di attesa con la sola bolla.
  if (!loaded || !account) {
    return (
      <div className="app-frame flex items-center justify-center">
        <span aria-hidden className="apertura-bolla apertura-bolla-piccola" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="app-frame flex flex-col items-center justify-center px-6 text-center">
        <p className="text-sm font-semibold">Non riesco a leggere i tuoi dati</p>
        <p className="mt-2 text-xs text-muted-foreground">
          Sembra un problema di connessione momentaneo. I tuoi dati sono al sicuro, non è stato
          toccato nulla: riprova appena hai rete.
        </p>
        <button
          onClick={retryLoad}
          disabled={syncing}
          className="lime-fill mt-6 rounded-2xl px-6 py-3 text-sm font-semibold disabled:opacity-60"
        >
          {syncing ? "Verifico..." : "Riprova"}
        </button>
      </div>
    );
  }

  const locked = isFaceIdEnabled(account.id);

  if (!state.profilo.onboardingCompletato) {
    return locked ? (
      <FaceIdGate userId={account.id}>
        <Onboarding />
      </FaceIdGate>
    ) : (
      <Onboarding />
    );
  }

  const app = (
    <UiContext.Provider value={{ openAdd: apriAggiungi }}>
      <div className="app-frame">
        {/* Menu laterale: visibile solo su computer (vedi .app-sidebar). */}
        <SideNav onAdd={apriAggiungi} />
        {/* Profilo su telefono: bolla di vetro in alto a destra. */}
        <ProfiloBolla />
        {/* Titolo che si compatta in una pillola scorrendo, e "tira per aggiornare". */}
        <TitoloCompatto />
        <TiraPerAggiornare />
        <div className="app-scroll">
          {/* safe-x: margini laterali che diventano più larghi in orizzontale
              sugli iPhone con la tacca, così il contenuto non ci finisce sotto.
              pb-nav: spazio in fondo pari a barra + barra gesti + aria. */}
          {/*
           * pt: il contenuto parte sotto la barra di stato (ora, batteria)
           * di --aria-alta (vedi styles.css). Con meno spazio la prima riga
           * finiva dentro la sfumatura che iOS disegna sotto quella barra,
           * più alta da iOS 26, e la parte alta delle scritte sbiadiva.
           */}
          {/*
           * app-content + data-larghezza: su computer margini e larghezza
           * massima li decide styles.css. Home e Storico sono dashboard e
           * usano tutta la larghezza; Budget e Profilo sono due colonne di
           * schede e restano un po' più raccolti.
           */}
          <div
            data-larghezza={paginaLarga ? "larga" : "media"}
            className="app-content safe-x pb-nav mx-auto w-full max-w-[430px] pt-[calc(env(safe-area-inset-top,0px)+var(--aria-alta))]"
          >
            {children}
          </div>
        </div>

        {/*
         * Fascia sotto la barra di stato. L'app disegna il contenuto fin
         * sotto l'ora e la batteria (stile "black-translucent"): senza questa
         * fascia, scorrendo, i testi passavano sotto l'orologio e restavano
         * mezzi coperti. Ha lo stesso colore dello sfondo, quindi da ferma
         * non si vede; scorrendo, il contenuto ci sparisce sotto in modo
         * pulito, come nelle app native.
         */}
        <div aria-hidden className="status-bar-scrim" />

        {bannerVisible && (
          <div
            className={`fixed inset-x-0 top-0 z-50 bg-warn px-4 pb-2 text-center text-xs font-medium text-background transition-transform duration-300 ease-out ${
              bannerIn ? "translate-y-0" : "-translate-y-full"
            }`}
            style={{
              paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.5rem)",
              willChange: "transform",
            }}
          >
            Modifiche salvate sul telefono: si sincronizzano da sole appena la connessione lo
            permette
          </div>
        )}

        {/* Campo "preparatore" della tastiera: invisibile e non raggiungibile
            con la navigazione, serve solo a far aprire la tastiera dentro il
            gesto del dito (vedi apriAggiungi). Il carattere da 16px evita che
            iPhone ingrandisca la pagina quando riceve il fuoco. */}
        <input
          ref={primerRef}
          type="text"
          inputMode="decimal"
          tabIndex={-1}
          aria-hidden="true"
          readOnly
          className="pointer-events-none fixed bottom-0 left-0 h-px w-px opacity-0"
          style={{ fontSize: 16 }}
        />

        <BottomNav onAdd={apriAggiungi} />
        <AddExpenseModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          // Dalla sezione Scadenze il "+" parte già dalla scheda Scadenza.
          tipoIniziale={pathname.startsWith("/scadenze") ? "scadenza" : "spesa"}
        />
      </div>
    </UiContext.Provider>
  );

  return locked ? <FaceIdGate userId={account.id}>{app}</FaceIdGate> : app;
}
