-- ============================================================
--  Mínimo de mensajería (CUP)
--  Pegar en Supabase → SQL Editor → Run
--  Se puede ejecutar varias veces sin romper nada.
--  Los permisos ya existentes de "ajustes" cubren la columna nueva.
-- ============================================================

-- 0 = sin mínimo. Se edita desde el panel admin.
alter table public.ajustes
  add column if not exists minimo_envio numeric not null default 0 check (minimo_envio >= 0);
