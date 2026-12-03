import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { eliminaScontrino } from "./scontrini";
import { segnaRecente } from "./recenti";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { db } from "@/integrations/external/client";
import { loadRemoteState, persistDiff, wipeRemote } from "./remote";
import { saveOfflineCache, loadOfflineCache, clearOfflineCache } from "./offlineCache";
import { unisciModifiche } from "./unisci";
import { segnaPagata, type Pagamento } from "./scadenze";
import { trasforma as trasformaStato, type Destinazione, type Rif } from "./trasforma";
import {
  initialState,
  type AppState,
  type Category,
  type Recurring,
  type Scadenza,
  type Transaction,
} from "./types";
import { currentMonth, monthKey, shiftMonth, todayISO, uid } from "./format";
import { giornoDopo, occorrenzeTra, ultimoGiornoDelMese } from "./ricorrenze";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const sameState = (a: AppState, b: AppState) => JSON.stringify(a) === JSON.stringify(b);

/**
 * In modalità aereo (o senza rete in generale) "fetch" può restare in
 * attesa a lungo invece di fallire subito: il browser non gli mette da
 * solo un limite di tempo. Senza questo avvolgimento, un caricamento o un
 * salvataggio verso Supabase poteva restare bloccato indefinitamente,
 * tenendo l'app ferma sulla schermata di caricamento anche quando sul
 * telefono c'era già una copia dei dati pronta da usare.
 */
/*
 * Il limite di tempo si applica SOLO al caricamento iniziale, dove serve per
 * non restare bloccati sull'euro che gira quando manca la rete: dopo la
 * scadenza si riparte dalla copia salvata sul telefono.
 *
 * Sui SALVATAGGI invece non va messo, ed è una lezione imparata sul campo: un
 * salvataggio che supera il tempo limite viene comunque, molto spesso,
 * completato dal server. Interromperlo qui non lo annulla — lo fa solo
 * sembrare fallito, e questo produceva l'avviso "modifica non salvata" per
 * modifiche che in realtà erano andate a buon fine (si ritrovavano infatti
 * uscendo e rientrando dall'app).
 */
const NETWORK_TIMEOUT_MS = 3000;
function withTimeout<T>(promise: Promise<T>, ms = NETWORK_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Tempo scaduto: nessuna rete")), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

type Account = { id: string; email: string | null } | null;

type Ctx = {
  state: AppState;
  loaded: boolean;
  loadError: boolean;
  retryLoad: () => void;
  account: Account;
  syncing: boolean;
  offlinePending: boolean;
  signOut: () => Promise<void>;
  update: (fn: (s: AppState) => AppState) => void;
  /** Restituisce l'id della nuova spesa (serve per collegarle lo scontrino). */
  addTransaction: (t: Omit<Transaction, "id">) => string;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, "id">>) => void;
  deleteTransaction: (id: string) => void;
  addCategory: (c: Omit<Category, "id">) => Category;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  deleteCategory: (id: string) => boolean;
  /** Restituisce l'id della nuova ricorrente. */
  addRecurring: (r: Omit<Recurring, "id">) => string;
  addScadenza: (x: Omit<Scadenza, "id" | "archiviata">) => void;
  updateScadenza: (id: string, patch: Partial<Scadenza>) => void;
  deleteScadenza: (id: string) => void;
  /** Crea la spesa e sposta (o archivia) la scadenza: vedi lib/scadenze.ts. */
  pagaScadenza: (id: string, pagamento: Pagamento) => string;
  /**
   * Trasforma una spesa da un tipo all'altro (vedi lib/trasforma.ts).
   * Restituisce il riferimento al nuovo oggetto, o null se non è possibile.
   */
  trasforma: (da: Rif, verso: Destinazione) => Rif | null;
  updateRecurring: (id: string, patch: Partial<Recurring>) => void;
  deleteRecurring: (id: string) => void;
  dismissTip: (id: string) => void;
  reset: () => void;
};

const AppContext = createContext<Ctx | null>(null);

/**
 * Registra le spese ricorrenti che sono già scadute e non ancora inserite.
 *
 * Prima si ragionava per MESI (un segnaposto "ultimo mese generato"): non
 * bastava più, perché con la cadenza settimanale una ricorrenza può cadere
 * più volte nello stesso mese. Ora si ragiona per DATE: si guarda l'ultima
 * occorrenza registrata e si recuperano tutte quelle cadute da allora a oggi,
 * chiedendo a lib/ricorrenze.ts quando cade la serie — la stessa funzione che
 * usano le spese previste, così le due non possono discordare.
 */
export function runRecurring(s: AppState): { next: AppState; created: number } {
  const oggi = todayISO();
  let created = 0;
  const transazioni = [...s.transazioni];
  const ricorrenti = s.ricorrenti.map((r) => {
    if (!r.attiva) return r;
    if (!s.categorie.some((c) => c.id === r.categoria)) return r;

    let da: string;
    if (r.ultimaData) {
      da = giornoDopo(r.ultimaData);
    } else if (r.ultimaGenerazione) {
      // Ricorrenza creata prima delle cadenze personalizzate: si sapeva solo
      // il MESE fino al quale era stata registrata. Si riprende dal giorno
      // successivo alla fine di quel mese, altrimenti si ricreerebbero spese
      // di mesi già registrati (doppioni sul passato).
      da = giornoDopo(ultimoGiornoDelMese(r.ultimaGenerazione));
    } else {
      da = r.inizio;
    }

    const occorrenze = occorrenzeTra(r, da, oggi);
    if (occorrenze.length === 0) return r;

    for (const d of occorrenze) {
      transazioni.push({
        id: uid(),
        importo: r.importo,
        categoria: r.categoria,
        data: d,
        nota: r.nome,
        ricorrenteId: r.id,
        // Il segno 730 della ricorrente passa a ogni spesa registrata.
        ...(r.detrazione ? { detrazione: r.detrazione, tracciabile: r.tracciabile ?? true } : {}),
      });
      created++;
    }
    return { ...r, ultimaData: occorrenze[occorrenze.length - 1] as string };
  });
  return { next: { ...s, transazioni, ricorrenti }, created };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => initialState());
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [account, setAccount] = useState<Account>(null);
  const [syncing, setSyncing] = useState(false);
  const [offlinePending, setOfflinePending] = useState(false);
  const accountRef = useRef<Account>(null);
  // baseline = ultimo stato confermato come salvato con successo sul database.
  const baseline = useRef<AppState | null>(null);
  // pending = stato più recente non ancora confermato, presente solo mentre si è offline.
  const pending = useRef<AppState | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const loadFor = useCallback(async (userId: string) => {
    setSyncing(true);
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const remote = await withTimeout(loadRemoteState(userId));

        // C'era una modifica fatta offline mai arrivata al server (l'app è
        // stata chiusa del tutto prima che la rete tornasse, e ora si riapre
        // già connessa)? Senza questo controllo verrebbe sovrascritta in
        // silenzio dal solo stato del server, perdendola per sempre.
        const cached = loadOfflineCache(userId);
        const pendingEdits = cached && !sameState(cached.baseline, cached.state);

        if (pendingEdits) {
          /*
           * Le modifiche fatte sul telefono si applicano SOPRA allo stato del
           * server, invece di sostituirlo: altrimenti tutto ciò che è
           * cambiato altrove nel frattempo (una spesa dettata a Siri) verrebbe
           * cancellato al primo salvataggio. Vedi lib/unisci.ts.
           */
          const unito = unisciModifiche(remote, cached.baseline, cached.state);
          baseline.current = remote;
          setState(unito);
          setLoaded(true);
          setLoadError(false);
          try {
            // Rete appena verificata funzionante: si prova a sincronizzare
            // subito, invece di aspettare un evento "online" che non
            // arriverà più (la connessione non sta "tornando", c'è già).
            await withTimeout(persistDiff(remote, unito, userId));
            baseline.current = unito;
            saveOfflineCache(userId, unito, unito);
            toast.success("Modifiche fatte offline sincronizzate");
          } catch {
            pending.current = unito;
            setOfflinePending(true);
            saveOfflineCache(userId, remote, unito);
          }
        } else {
          const { next, created } = runRecurring(remote);
          baseline.current = remote;
          setState(next);
          setLoaded(true);
          setLoadError(false);
          // Copia locale aggiornata: è quella che permetterà di aprire
          // l'app anche senza rete la prossima volta.
          saveOfflineCache(userId, remote, next);
          if (created > 0) {
            setTimeout(
              () =>
                toast.success(
                  created === 1
                    ? "1 spesa ricorrente registrata"
                    : `${created} spese ricorrenti registrate`,
                ),
              400,
            );
          }
        }
        break;
      } catch {
        if (attempt < maxAttempts) {
          // Primo tentativo fallito subito dopo l'apertura: spesso è solo la rete
          // non ancora pronta (avvio a freddo). Riprova in silenzio prima di
          // disturbare l'utente con l'errore.
          await sleep(600 * attempt);
          continue;
        }
        // Nessuna rete raggiungibile dopo tre tentativi: invece di bloccarsi
        // sulla schermata di errore, si prova a ripartire dall'ultima copia
        // salvata sul telefono. Se conteneva modifiche non ancora
        // sincronizzate (l'app era stata chiusa offline con qualcosa in
        // sospeso), quelle restano in coda e ripartono da sole non appena
        // torna la rete (vedi l'effetto "online" più sotto).
        const cached = loadOfflineCache(userId);
        if (cached) {
          baseline.current = cached.baseline;
          setState(cached.state);
          setLoaded(true);
          setLoadError(false);
          if (!sameState(cached.baseline, cached.state)) {
            pending.current = cached.state;
            setOfflinePending(true);
          }
        } else {
          // Primo utilizzo mai riuscito su questo telefono: senza una copia
          // precedente non c'è nulla da mostrare, serve davvero la rete.
          setLoaded(true);
          setLoadError(true);
        }
      }
    }
    setSyncing(false);
  }, []);

  const retryLoad = useCallback(() => {
    const acc = accountRef.current;
    if (acc) void loadFor(acc.id);
  }, [loadFor]);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      // I link nelle email (conferma iscrizione, reset password) possono arrivare
      // con "?code=..." nell'URL (flusso PKCE di Supabase): va scambiato
      // esplicitamente con una sessione vera prima di controllare chi è
      // collegato, altrimenti il link non autentica mai l'utente. Il flusso
      // "implicito" più vecchio (token nell'hash dell'URL) resta gestito da
      // solo dal client Supabase, qui serve occuparsi solo del caso "code".
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      if (code) {
        await db.auth.exchangeCodeForSession(code);
        url.searchParams.delete("code");
        window.history.replaceState({}, "", url.pathname + url.search);
      }

      const { data } = await db.auth.getSession();
      if (cancelled) return;
      const user = data.session?.user;
      if (user) {
        const acc = { id: user.id, email: user.email ?? null };
        accountRef.current = acc;
        setAccount(acc);
        void loadFor(user.id);
      } else {
        baseline.current = null;
        setState(initialState());
        setLoaded(true);
        setLoadError(false);
      }
    };

    void init();

    const { data: sub } = db.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      const user = session?.user;
      if (user) {
        if (accountRef.current?.id === user.id) return;
        const acc = { id: user.id, email: user.email ?? null };
        accountRef.current = acc;
        setAccount(acc);
        setLoaded(false);
        void loadFor(user.id);
      } else {
        if (accountRef.current) clearOfflineCache(accountRef.current.id);
        accountRef.current = null;
        baseline.current = null;
        pending.current = null;
        setOfflinePending(false);
        setAccount(null);
        setState(initialState());
        setLoaded(true);
        setLoadError(false);
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [loadFor]);

  // Ogni modifica dello stato viene sincronizzata come differenza sulle tabelle.
  // - Se il server rifiuta davvero la scrittura, si torna all'ultimo stato salvato:
  //   non deve mai sembrare salvato in locale qualcosa che sul database non c'è.
  // - Se invece manca solo la connessione, la modifica resta in locale in coda
  //   e riparte da sola non appena la rete torna disponibile (vedi effect sotto).
  useEffect(() => {
    const acc = accountRef.current;
    const prev = baseline.current;
    if (!loaded || !acc || !prev || prev === state) return;
    const attempted = state;
    // Salvata subito, prima ancora di sapere se il salvataggio su Supabase
    // andrà a buon fine: se l'app viene chiusa (o il telefono va offline)
    // proprio in questo istante, la modifica non si perde comunque.
    saveOfflineCache(acc.id, prev, attempted);
    setSyncing(true);
    queue.current = queue.current
      .then(async () => {
        const maxAttempts = 3;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            // Nessun limite di tempo qui: vedi la nota su NETWORK_TIMEOUT_MS.
            await persistDiff(prev, attempted, acc.id);
            return;
          } catch (err) {
            if (attempt < maxAttempts) {
              // Intoppo di rete momentaneo: si riprova in silenzio, con attese
              // via via più lunghe. Nessun avviso all'utente: finché la
              // modifica resta in coda non è persa.
              await sleep(600 * attempt);
              continue;
            }
            throw err;
          }
        }
      })
      .then(() => {
        baseline.current = attempted;
        pending.current = null;
        setOfflinePending(false);
        saveOfflineCache(acc.id, attempted, attempted);
      })
      .catch(() => {
        // La modifica NON viene più annullata e nessun errore viene mostrato.
        // Prima, se il browser si diceva online, si tornava indietro e si
        // avvisava "modifica non salvata": ma la scrittura poteva essere
        // comunque arrivata al server (le operazioni partono in parallelo e
        // possono riuscire in parte), e infatti ricomparivano riaprendo l'app.
        // Ora resta semplicemente in coda e riparte da sola: vedi l'effetto
        // di riprova automatica più sotto.
        pending.current = attempted;
        setOfflinePending(true);
      })
      .finally(() => setSyncing(false));
  }, [state, loaded]);

  /*
   * RIPROVA AUTOMATICA delle modifiche in coda.
   *
   * Parte da sola in tre occasioni:
   * 1. quando il telefono segnala che la connessione è tornata;
   * 2. quando si torna sull'app dopo averla lasciata in secondo piano;
   * 3. ogni 15 secondi, come rete di sicurezza — perché il caso più
   *    fastidioso è quello in cui il telefono si dice online ma la
   *    connessione è di fatto assente per qualche istante: in quel caso
   *    l'evento "connessione tornata" non arriva mai, e prima l'unico modo
   *    per far ripartire il salvataggio era uscire e rientrare dall'app.
   *
   * Il messaggio di conferma compare solo quando la modifica viene davvero
   * salvata, e mai un errore: se un tentativo non riesce, semplicemente si
   * riproverà, senza allarmare per nulla.
   */
  useEffect(() => {
    let inCorso = false;

    function retry() {
      const acc = accountRef.current;
      const prev = baseline.current;
      const attempted = pending.current;
      if (!acc || !prev || !attempted || inCorso) return;
      inCorso = true;
      setSyncing(true);
      queue.current = queue.current
        .then(() => persistDiff(prev, attempted, acc.id))
        .then(() => {
          baseline.current = attempted;
          pending.current = null;
          setOfflinePending(false);
          saveOfflineCache(acc.id, attempted, attempted);
          toast.success("Modifiche sincronizzate");
        })
        .catch(() => {
          // Silenzio voluto: resta in coda, si riprova al giro successivo.
        })
        .finally(() => {
          inCorso = false;
          setSyncing(false);
        });
    }

    function onVisibile() {
      if (document.visibilityState === "visible") retry();
    }

    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", onVisibile);
    const timer = window.setInterval(retry, 15000);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisibile);
      window.clearInterval(timer);
    };
  }, []);

  /*
   * RICARICA AL RITORNO NELL'APP
   *
   * Le spese ora cambiano anche da fuori (Siri). Tornando sull'app dopo
   * averla lasciata in secondo piano si rileggono i dati dal server, così
   * quello che si è dettato compare senza dover chiudere e riaprire.
   *
   * Solo se sul telefono non c'è nulla in attesa di salvataggio: in quel
   * caso ci pensa la sincronizzazione normale, e ricaricare ora
   * sovrascriverebbe la modifica in corso. Al massimo una volta ogni 20
   * secondi, per non rileggere tutto a ogni cambio di app.
   */
  const statoRef = useRef(state);
  statoRef.current = state;
  useEffect(() => {
    if (!loaded) return;
    let ultima = Date.now();
    let inCorso = false;
    const nienteInSospeso = (base: AppState) =>
      !pending.current && baseline.current === base && sameState(base, statoRef.current);

    async function ricarica() {
      const acc = accountRef.current;
      const base = baseline.current;
      if (document.visibilityState !== "visible" || !acc || !base || inCorso) return;
      if (Date.now() - ultima < 20_000 || !nienteInSospeso(base)) return;
      inCorso = true;
      ultima = Date.now();
      try {
        const remote = await withTimeout(loadRemoteState(acc.id));
        // Nel frattempo l'utente ha già toccato qualcosa: si lascia stare.
        if (!nienteInSospeso(base) || sameState(remote, base)) return;
        const { next } = runRecurring(remote);
        baseline.current = remote;
        setState(next);
        saveOfflineCache(acc.id, remote, next);
      } catch {
        // Rete assente: si riproverà al prossimo ritorno sull'app.
      } finally {
        inCorso = false;
      }
    }

    document.addEventListener("visibilitychange", ricarica);
    return () => document.removeEventListener("visibilitychange", ricarica);
  }, [loaded]);

  const update = useCallback((fn: (s: AppState) => AppState) => setState((s) => fn(s)), []);

  const signOut = useCallback(async () => {
    await db.auth.signOut();
    if (accountRef.current) clearOfflineCache(accountRef.current.id);
    accountRef.current = null;
    baseline.current = null;
    pending.current = null;
    setOfflinePending(false);
    setAccount(null);
    setState(initialState());
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      state,
      loaded,
      loadError,
      retryLoad,
      account,
      syncing,
      offlinePending,
      signOut,
      update,
      addTransaction: (t) => {
        const id = uid();
        segnaRecente(id);
        update((s) => ({ ...s, transazioni: [...s.transazioni, { ...t, id }] }));
        return id;
      },
      updateTransaction: (id, patch) =>
        update((s) => ({
          ...s,
          transazioni: s.transazioni.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),
      deleteTransaction: (id) =>
        update((s) => {
          // Con la spesa se ne vanno anche i suoi allegati (se non servono altrove).
          const allegati = s.transazioni.find((t) => t.id === id)?.allegati ?? [];
          for (const a of allegati) {
            const usato =
              s.transazioni.some((t) => t.id !== id && t.allegati?.includes(a)) ||
              s.ricorrenti.some((r) => r.allegati?.includes(a));
            if (!usato) void eliminaScontrino(a);
          }
          return { ...s, transazioni: s.transazioni.filter((t) => t.id !== id) };
        }),
      addCategory: (c) => {
        const cat: Category = { ...c, id: uid() };
        update((s) => ({ ...s, categorie: [...s.categorie, cat] }));
        return cat;
      },
      updateCategory: (id, patch) =>
        update((s) => ({
          ...s,
          categorie: s.categorie.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      deleteCategory: (id) => {
        const used =
          state.transazioni.some((t) => t.categoria === id) ||
          state.ricorrenti.some((r) => r.categoria === id) ||
          (state.scadenze ?? []).some((x) => x.categoria === id && !x.archiviata);
        if (used) return false;
        update((s) => ({ ...s, categorie: s.categorie.filter((c) => c.id !== id) }));
        return true;
      },
      /*
       * Creare o riattivare una ricorrenza può renderla già "in ritardo" da
       * subito: es. giorno 6 con cadenza mensile, creata proprio il 6. Prima
       * qui si aggiungeva solo la regola, e la spesa del mese in corso
       * arrivava soltanto alla PROSSIMA apertura dell'app (unico punto in cui
       * girava runRecurring) — nella stessa sessione sembrava che la
       * ricorrenza "non funzionasse". Ora si richiama subito la stessa
       * funzione che genera le spese scadute, così l'eventuale occorrenza di
       * oggi (o di date già passate) compare all'istante, senza dover
       * chiudere e riaprire l'app.
       */
      addRecurring: (r) => {
        const id = uid();
        update((s) => {
          const conNuova: AppState = {
            ...s,
            ricorrenti: [...s.ricorrenti, { ...r, id }],
          };
          return runRecurring(conNuova).next;
        });
        return id;
      },
      updateRecurring: (id, patch) =>
        update((s) => {
          const aggiornata: AppState = {
            ...s,
            ricorrenti: s.ricorrenti.map((r) => (r.id === id ? { ...r, ...patch } : r)),
          };
          return runRecurring(aggiornata).next;
        }),
      deleteRecurring: (id) =>
        update((s) => ({ ...s, ricorrenti: s.ricorrenti.filter((r) => r.id !== id) })),
      addScadenza: (x) =>
        update((s) => ({
          ...s,
          scadenze: [...(s.scadenze ?? []), { ...x, id: uid(), archiviata: false }],
        })),
      updateScadenza: (id, patch) =>
        update((s) => ({
          ...s,
          scadenze: (s.scadenze ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)),
        })),
      deleteScadenza: (id) =>
        update((s) => ({ ...s, scadenze: (s.scadenze ?? []).filter((x) => x.id !== id) })),
      pagaScadenza: (id, pagamento) => {
        const spesaId = uid();
        segnaRecente(spesaId);
        update((s) => segnaPagata(s, id, pagamento, spesaId));
        return spesaId;
      },
      trasforma: (da, verso) => {
        const nuovoId = uid();
        const prova = trasformaStato(state, da, verso, nuovoId);
        if (!prova) return null;
        update((s) => {
          const r = trasformaStato(s, da, verso, nuovoId);
          if (!r) return s;
          // Una ricorrente nata da una scadenza già passata registra subito
          // la sua spesa, come quando la si crea da zero (vedi addRecurring).
          return verso === "ricorrente" ? runRecurring(r.state).next : r.state;
        });
        return prova.nuovo;
      },
      dismissTip: (id) => update((s) => ({ ...s, consigliIgnorati: [...s.consigliIgnorati, id] })),
      reset: () => {
        const acc = accountRef.current;
        if (acc) {
          setSyncing(true);
          clearOfflineCache(acc.id);
          queue.current = queue.current
            .then(() => wipeRemote(acc.id))
            .catch(() => {
              toast.error("Reimpostazione non riuscita");
            })
            .finally(() => setSyncing(false));
        }
        baseline.current = initialState();
        pending.current = null;
        setOfflinePending(false);
        setState(initialState());
      },
    }),
    [state, loaded, loadError, retryLoad, account, syncing, offlinePending, signOut, update],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp deve essere usato dentro AppProvider");
  return ctx;
}

/* ---------- selettori ---------- */

export function txInMonth(txs: Transaction[], mk: string | "all") {
  if (mk === "all") return txs;
  return txs.filter((t) => monthKey(t.data) === mk);
}

export function sum(txs: Transaction[]) {
  return txs.reduce((a, t) => a + t.importo, 0);
}

export function totalsByCategory(txs: Transaction[]) {
  const map = new Map<string, number>();
  for (const t of txs) map.set(t.categoria, (map.get(t.categoria) ?? 0) + t.importo);
  return map;
}
