import { eur } from "@/lib/format";
import { useNumeroAnimato } from "@/hooks/use-numero-animato";

/** Importo in euro che scorre al nuovo valore quando cambia. */
export function NumeroEuro({ valore }: { valore: number }) {
  return <>{eur(useNumeroAnimato(valore))}</>;
}
