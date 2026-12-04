-- ============================================================
--  Precio por sabor y tasa CUP/USD
--  Pegar en Supabase → SQL Editor → Run
--  Se puede ejecutar varias veces sin romper nada.
--  Los permisos ya existentes de las tablas cubren las columnas nuevas.
-- ============================================================

-- Precio de cada sabor, en USD (vacío = "precio a consultar").
alter table public.sabores
  add column if not exists precio numeric check (precio >= 0);

-- Tasa de cambio: cuántos CUP vale 1 USD (vacío = no mostrar conversión).
alter table public.ajustes
  add column if not exists tasa_usd numeric check (tasa_usd > 0);
