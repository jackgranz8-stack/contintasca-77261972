-- Copia dei dati di una scadenza messa nel calendario personale ("+ Calendario").
-- Serve all'app per avvisare quando la scadenza cambia e il calendario va aggiornato.
alter table public.scadenze add column if not exists calendar_event jsonb;
