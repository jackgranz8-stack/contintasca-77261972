-- Segno 730 e foto (contratto, fattura) anche sulle spese ricorrenti.
-- Il segno 730 passa alle spese che la ricorrente registra.
alter table public.recurring add column if not exists deduction text;
alter table public.recurring add column if not exists traceable boolean;
alter table public.recurring add column if not exists receipt_path text;
