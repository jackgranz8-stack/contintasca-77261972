-- Segno "730" sulle spese e foto degli scontrini.
alter table public.transactions add column if not exists deduction text;
alter table public.transactions add column if not exists traceable boolean;
alter table public.transactions add column if not exists receipt_path text;

-- Archivio privato degli scontrini: ogni utente vede solo la sua cartella
-- (il primo pezzo del percorso è il suo id).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scontrini', 'scontrini', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "scontrini_leggi_propri" on storage.objects for select to authenticated
  using (bucket_id = 'scontrini' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "scontrini_carica_propri" on storage.objects for insert to authenticated
  with check (bucket_id = 'scontrini' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "scontrini_elimina_propri" on storage.objects for delete to authenticated
  using (bucket_id = 'scontrini' and (storage.foldername(name))[1] = (select auth.uid())::text);
