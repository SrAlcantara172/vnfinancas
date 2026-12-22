-- Migration aditiva: preserva compras, faturas, paid_invoices e ajustes existentes
alter table if exists public.cards
  add column if not exists benefit_limit numeric(12,2),
  add column if not exists recharge_day smallint,
  add column if not exists meal_adjustments_by_month jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cards_recharge_day_1_31_chk'
  ) then
    alter table public.cards
      add constraint cards_recharge_day_1_31_chk
      check (recharge_day is null or (recharge_day between 1 and 31));
  end if;
end $$;

update public.cards
set benefit_limit = coalesce(benefit_limit, credit_limit, 0)
where kind = 'meal';
