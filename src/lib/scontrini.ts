import { db } from "@/integrations/external/client";

/**
 * ALLEGATI DELLE SPESE (foto di scontrini, fatture in PDF)
 *
 * Vanno nell'archivio privato "scontrini" su Supabase, nella cartella
 * dell'utente: le regole del database permettono a ciascuno di vedere solo la
 * propria. Le foto prima di caricarle si rimpiccioliscono (uno scontrino si
 * legge benissimo a 1600 px: 200-400 KB invece di 3-5 MB); i PDF vanno così
 * come sono, fino a 10 MB.
 */

const ARCHIVIO = "scontrini";
const LATO_MAX = 1600;
export const MAX_FILE = 10 * 1024 * 1024;
/** Cosa si può allegare dal selettore "File". */
export const TIPI_FILE = "image/*,application/pdf,.pdf";

const ESTENSIONI_IMMAGINE = /\.(jpe?g|png|webp|heic|heif)$/i;

/** Vero se il percorso (o il nome) è una foto, falso se è un altro file (PDF). */
export const eImmagine = (percorso: string) => ESTENSIONI_IMMAGINE.test(percorso);

/** Riduce una foto a JPEG di al massimo LATO_MAX px sul lato lungo. */
export async function comprimiFoto(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scala = Math.min(1, LATO_MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scala);
  canvas.height = Math.round(bitmap.height * scala);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
}

/**
 * Carica un allegato e restituisce il percorso, o null se non riesce.
 * Le foto diventano JPEG compressi; i PDF restano come sono.
 */
export async function caricaAllegato(
  userId: string,
  chiave: string,
  file: File,
): Promise<string | null> {
  const base = `${userId}/${chiave}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  let corpo: Blob = file;
  let percorso: string;
  let tipo: string;
  if (pdf) {
    percorso = `${base}.pdf`;
    tipo = "application/pdf";
  } else {
    const compressa = await comprimiFoto(file);
    if (compressa) {
      corpo = compressa;
      percorso = `${base}.jpg`;
      tipo = "image/jpeg";
    } else {
      // Formato che il browser non sa aprire (es. HEIC su computer): così com'è.
      const ext = (file.name.match(/\.(\w+)$/)?.[1] ?? "jpg").toLowerCase();
      percorso = `${base}.${ext}`;
      tipo = file.type || "image/jpeg";
    }
  }
  if (corpo.size > MAX_FILE) return null;
  const { error } = await db.storage
    .from(ARCHIVIO)
    .upload(percorso, corpo, { contentType: tipo, upsert: false });
  return error ? null : percorso;
}

export async function eliminaScontrino(percorso: string): Promise<void> {
  await db.storage
    .from(ARCHIVIO)
    .remove([percorso])
    .catch(() => undefined);
}

/** Link temporanei (1 ora) per vedere gli allegati. */
export async function linkScontrini(percorsi: string[]): Promise<Record<string, string>> {
  if (percorsi.length === 0) return {};
  const { data } = await db.storage.from(ARCHIVIO).createSignedUrls(percorsi, 3600);
  const mappa: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) mappa[d.path] = d.signedUrl;
  return mappa;
}

/** Nome del file da scaricare: "scontrino-2026-12-02-farmacia-2.pdf". */
export function nomeFileScontrino(
  data: string,
  descrizione: string,
  estensione = "jpg",
  numero?: number,
): string {
  const pulita = descrizione
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `scontrino-${data}${pulita ? `-${pulita}` : ""}${numero ? `-${numero}` : ""}.${estensione}`;
}

/** Estensione di un percorso o di un nome di file ("pdf", "jpg"...). */
export const estensione = (nome: string) => (nome.match(/\.(\w+)$/)?.[1] ?? "jpg").toLowerCase();

/**
 * Scarica un allegato. Sul telefono apre il foglio di condivisione (da lì
 * "Salva immagine" o "Salva su File"); sul computer scarica il file.
 */
export async function scaricaFoto(url: string, nomeFile: string): Promise<boolean> {
  try {
    const blob = await fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    });
    const file = new File([blob], nomeFile, { type: blob.type || "application/octet-stream" });
    const touch = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
    if (touch && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return true;
    }
    const link = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = link;
    a.download = nomeFile;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(link), 10_000);
    return true;
  } catch (e) {
    // Condivisione annullata dall'utente: non è un errore.
    return e instanceof DOMException && e.name === "AbortError";
  }
}
