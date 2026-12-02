-- Tolta la funzione "+ Calendario": la colonna non serve più.
alter table public.scadenze drop column if exists calendar_event;
