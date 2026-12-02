-- Più allegati (foto o PDF) per spesa e per ricorrente.
alter table public.transactions add column if not exists attachments text[];
alter table public.recurring add column if not exists attachments text[];
-- Le foto singole già caricate diventano il primo allegato.
update public.transactions set attachments = array[receipt_path] where receipt_path is not null and attachments is null;
update public.recurring set attachments = array[receipt_path] where receipt_path is not null and attachments is null;
-- L'archivio accetta anche i PDF, fino a 10 MB.
update storage.buckets
  set file_size_limit = 10485760,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
  where id = 'scontrini';
