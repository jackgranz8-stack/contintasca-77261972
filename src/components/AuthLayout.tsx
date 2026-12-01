import type { ReactNode } from "react";
import { BellRing, Monitor, PieChart, Zap } from "lucide-react";

const punti = [
  { icon: Zap, testo: "Registri una spesa in pochi secondi, anche a voce o scrivendola a parole" },
  { icon: PieChart, testo: "Budget per categoria, spese ricorrenti e consigli sui tuoi numeri" },
  { icon: BellRing, testo: "Avvisi quando ti avvicini al limite del mese" },
  { icon: Monitor, testo: "Stessi dati su telefono e computer, sempre sincronizzati" },
];

/**
 * Cornice comune delle pagine di accesso (login, registrazione, nuova
 * password).
 *
 * Telefono: identica a prima, una colonna con il modulo.
 * Computer (styles.css, .auth-split): schermo diviso in due. A sinistra un
 * pannello di presentazione dell'app, a destra il modulo centrato. Il
 * pannello esiste solo su computer: sul telefono è nascosto via CSS, quindi
 * la pagina non cambia né si sposta all'apertura.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-page auth-split mx-auto w-full max-w-[430px] px-5 pt-[calc(env(safe-area-inset-top,0px)+56px)] pb-[calc(env(safe-area-inset-bottom,0px)+64px)]">
      <aside className="auth-hero hidden desk:flex" aria-hidden>
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-xl" />
          <span className="text-lg font-semibold tracking-tight">Conti in Tasca</span>
        </div>

        <div className="max-w-[520px]">
          <h2 className="text-5xl font-semibold tracking-tight">
            Le tue spese,
            <br />
            <span className="text-primary">sotto controllo.</span>
          </h2>
          <p className="mt-4 text-base text-muted-foreground">
            Un'app semplice per sapere quanto spendi, dove e quanto ti resta per il mese.
          </p>

          <ul className="mt-10 space-y-4">
            {punti.map(({ icon: Icon, testo }) => (
              <li key={testo} className="flex items-center gap-3.5 text-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Icon size={17} />
                </span>
                {testo}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-muted-foreground">
          I dati sono legati al tuo account e disponibili su ogni dispositivo.
        </p>
      </aside>

      <div className="desk:flex desk:min-h-screen desk:items-center desk:justify-center desk:px-12 desk:py-16">
        <div className="w-full desk:max-w-[400px]">{children}</div>
      </div>
    </div>
  );
}
