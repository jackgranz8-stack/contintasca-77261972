-- Scadenze: bollo, assicurazione, revisione, IMU, documenti...
-- Diverse dalle spese ricorrenti: non si registrano da sole. Alla data l'app
-- avvisa, e quando l'utente la segna "pagata" crea la spesa e sposta la
-- scadenza alla volta successiva (o la archivia se è una tantum).

create table if not exists public.scadenze (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  -- Importo previsto: quello vero si conferma quando la si segna pagata.
  amount numeric not null default 0 check (amount >= 0),
  -- Prossima data in cui scade.
  due_date date not null,
  -- Ogni quanti mesi si ripete: null = una tantum, 12 = ogni anno, 24 = ogni due.
  every_months integer check (every_months is null or every_months between 1 and 120),
  -- Quanti giorni prima avvisare (per i promemoria).
  notice_days integer not null default 7 check (notice_days between 0 and 90),
  note text not null default '',
  -- Una tantum già pagate: restano per lo storico ma escono dalle liste.
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scadenze_user_due_idx on public.scadenze (user_id, due_date);

alter table public.scadenze enable row level security;

-- Ognuno vede e modifica solo le proprie, come per le altre tabelle.
drop policy if exists own_scadenze on public.scadenze;
create policy own_scadenze on public.scadenze
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop trigger if exists trg_scadenze_updated_at on public.scadenze;
create trigger trg_scadenze_updated_at
  before update on public.scadenze
  for each row execute function public.set_updated_at();

-- Collegamento spesa -> scadenza pagata (come recurring_id per le ricorrenti,
-- senza vincolo: eliminare una scadenza non deve toccare le spese già fatte).
alter table public.transactions add column if not exists scadenza_id uuid;
