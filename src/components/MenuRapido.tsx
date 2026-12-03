import { useCallback, useEffect, useState } from "react";
import { useTieniPremuto } from "@/hooks/use-tieni-premuto";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";

export type VoceMenu = {
  etichetta: string;
  icona: LucideIcon;
  onClick: () => void;
  pericolosa?: boolean;
};

/**
 * MENU "TIENI PREMUTO" (come il menu contestuale di iPhone): sfondo sfocato
 * e una lista di azioni vicino al dito. Si chiude toccando fuori o con Esc.
 */
export function MenuRapido({
  x,
  y,
  titolo,
  voci,
  onChiudi,
}: {
  x: number;
  y: number;
  titolo?: string | undefined;
  voci: VoceMenu[];
  onChiudi: () => void;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onChiudi();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);

  // Il menu resta dentro lo schermo: sopra il dito se in basso, sotto se in alto.
  const altezza = 52 * voci.length + (titolo ? 36 : 0);
  const sotto = y + altezza + 24 < window.innerHeight;
  const top = sotto ? y + 12 : Math.max(16, y - altezza - 12);
  const left = Math.min(Math.max(16, x - 110), window.innerWidth - 236);

  return createPortal(
    <div data-overlay>
      <div className="menu-rapido-velo" onClick={onChiudi} />
      <div
        role="menu"
        className="menu-rapido"
        style={
          {
            top,
            left,
            "--origine-menu": `${x - left}px ${sotto ? "0" : "100%"}`,
          } as React.CSSProperties
        }
      >
        {titolo && (
          <p className="truncate border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
            {titolo}
          </p>
        )}
        {voci.map((v) => (
          <button
            key={v.etichetta}
            type="button"
            role="menuitem"
            onClick={() => {
              onChiudi();
              v.onClick();
            }}
            className={`flex w-full items-center justify-between gap-6 border-b border-border px-4 py-3.5 text-left text-sm last:border-b-0 active:bg-surface-2 ${
              v.pericolosa ? "text-danger" : ""
            }`}
          >
            {v.etichetta}
            <v.icona size={17} />
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}

/** Avvolge una riga: tenendola premuta si apre il menu rapido. Solo touch. */
export function ConMenuRapido({
  titolo,
  voci,
  children,
  className = "",
}: {
  titolo?: string | undefined;
  voci: VoceMenu[];
  children: React.ReactNode;
  className?: string;
}) {
  const [punto, setPunto] = useState<{ x: number; y: number } | null>(null);
  const gesti = useTieniPremuto((x, y) => setPunto({ x, y }));
  const chiudi = useCallback(() => setPunto(null), []);
  return (
    <div {...gesti} className={`senza-callout ${punto ? "riga-premuta" : ""} ${className}`}>
      {children}
      {punto && (
        <MenuRapido x={punto.x} y={punto.y} titolo={titolo} voci={voci} onChiudi={chiudi} />
      )}
    </div>
  );
}

/** Riga che, tenuta premuta a lungo, esegue un'azione (es. apre la modifica). */
export function TieniPremuto({
  onTieni,
  onClick,
  children,
  className = "",
}: {
  onTieni: () => void;
  onClick?: ((e: React.MouseEvent) => void) | undefined;
  children: React.ReactNode;
  className?: string;
}) {
  const [premuta, setPremuta] = useState(false);
  const gesti = useTieniPremuto(() => {
    setPremuta(true);
    window.setTimeout(() => setPremuta(false), 250);
    onTieni();
  });
  return (
    <div
      {...gesti}
      onClick={onClick}
      className={`senza-callout ${premuta ? "riga-premuta" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
