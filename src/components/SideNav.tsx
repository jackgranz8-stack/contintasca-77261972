import { Link, useRouterState } from "@tanstack/react-router";
import { CalendarClock, Home, List, PieChart, Plus, User } from "lucide-react";

/**
 * Le sezioni della barra in basso del telefono più Scadenze (per ora solo su
 * computer), con il numero
 * da premere sulla tastiera per raggiungerle (vedi le scorciatoie in AppShell).
 */
const voci = [
  { to: "/", label: "Home", icon: Home, tasto: "1" },
  { to: "/storico", label: "Storico", icon: List, tasto: "2" },
  { to: "/budget", label: "Budget", icon: PieChart, tasto: "3" },
  { to: "/scadenze", label: "Scadenze", icon: CalendarClock, tasto: "4" },
  { to: "/profilo", label: "Profilo", icon: User, tasto: "5" },
] as const;

/**
 * Menu laterale della versione da computer.
 *
 * Su telefono non si vede (lo nasconde styles.css, classe .app-sidebar): lì
 * resta la barra "a nuvola" in basso. Su computer invece la barra in basso
 * sparisce e le sezioni stanno qui, sempre visibili, con il pulsante "Nuova
 * spesa" in evidenza in cima: è l'azione più frequente, come il "+" al centro
 * della barra del telefono.
 */
export function SideNav({ onAdd }: { onAdd: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <aside className="app-sidebar" aria-label="Navigazione principale">
      <div className="flex items-center gap-2.5 px-2 pt-1 pb-7">
        <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-[10px]" />
        <span className="text-[15px] font-semibold tracking-tight">Conti in Tasca</span>
      </div>

      {/* Il "+" verde, come al centro della barra del telefono: apre sempre lo
          stesso foglio, dove si sceglie se è una spesa, una programmata, una
          ricorrente o una scadenza. */}
      <button
        type="button"
        onClick={onAdd}
        aria-label="Nuova spesa"
        title="Nuova spesa (tasto N)"
        className="lime-fill float-shadow mb-6 flex h-11 w-full items-center justify-center rounded-xl transition-transform active:scale-[0.98]"
      >
        <Plus size={24} strokeWidth={2.8} />
      </button>

      <nav>
        <ul className="space-y-1">
          {voci.map((v) => {
            const attiva = v.to === "/" ? pathname === "/" : pathname.startsWith(v.to);
            const Icon = v.icon;
            return (
              <li key={v.to}>
                <Link
                  to={v.to}
                  aria-current={attiva ? "page" : undefined}
                  className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                    attiva
                      ? "bg-[var(--nav-pill)] font-medium text-foreground"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground"
                  }`}
                >
                  <Icon
                    size={19}
                    fill={attiva ? "currentColor" : "none"}
                    strokeWidth={attiva ? 1.6 : 1.8}
                  />
                  {v.label}
                  <kbd className="ml-auto font-sans text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                    {v.tasto}
                  </kbd>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <p className="mt-auto px-2 text-[11px] leading-relaxed text-muted-foreground">
        Scorciatoie: <span className="font-medium text-foreground">N</span> nuovo ·{" "}
        <span className="font-medium text-foreground">1–5</span> sezioni ·{" "}
        <span className="font-medium text-foreground">Esc</span> chiudi
      </p>
    </aside>
  );
}
