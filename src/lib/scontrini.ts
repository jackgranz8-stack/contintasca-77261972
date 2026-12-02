import { db } from "@/integrations/external/client";

/**
 * FOTO DEGLI SCONTRINI
 *
 * Le foto vanno nell'archivio privato "scontrini" su Supabase, nella cartella
 * dell'utente (le regole del database permettono a ciascuno di vedere solo la
 * propria). Prima di caricarle si rimpiccioliscono: uno scontrino si legge
 * benissimo a 1600 px, e così pesa 200-400 KB invece di 3-5 MB.
 */

const ARCHIVIO = "scontrini";
const LATO_MAX = 1600;

/** Riduce la foto a JPEG di al massimo LATO_MAX px sul lato lungo. */
export async function comprimiFoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scala = Math.min(1, LATO_MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scala);
  canvas.height = Math.round(bitmap.height * scala);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
  return blob ?? file;
}

/** Carica la foto della spesa e restituisce il percorso, o null se non riesce. */
export async function caricaScontrino(
  userId: string,
  spesaId: string,
  foto: Blob,
): Promise<string | null> {
  const percorso = `${userId}/${spesaId}-${Date.now()}.jpg`;
  const { error } = await db.storage
    .from(ARCHIVIO)
    .upload(percorso, foto, { contentType: "image/jpeg", upsert: false });
  return error ? null : percorso;
}

export async function eliminaScontrino(percorso: string): Promise<void> {
  await db.storage
    .from(ARCHIVIO)
    .remove([percorso])
    .catch(() => undefined);
}

/** Link temporanei (1 ora) per vedere le foto, nell'ordine dei percorsi. */
export async function linkScontrini(percorsi: string[]): Promise<Record<string, string>> {
  if (percorsi.length === 0) return {};
  const { data } = await db.storage.from(ARCHIVIO).createSignedUrls(percorsi, 3600);
  const mappa: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) mappa[d.path] = d.signedUrl;
  return mappa;
}
