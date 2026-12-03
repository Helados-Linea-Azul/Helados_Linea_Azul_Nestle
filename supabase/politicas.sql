-- ============================================================
--  Permisos de la tabla "sabores"
--  Pegar en Supabase → SQL Editor → Run
-- ============================================================

-- 1. Lectura pública (YA APLICADO; se deja como referencia)
-- grant select on public.sabores to anon, authenticated;
-- alter table public.sabores enable row level security;
-- create policy "lectura pública" on public.sabores for select using (true);

-- 2. Solo el dueño puede modificar.
--    Cambia CORREO_DEL_DUEÑO por el correo de la cuenta que creaste en
--    Authentication → Users (las dos veces).
grant insert, update, delete on public.sabores to authenticated;

create policy "solo el dueño modifica" on public.sabores
  for all to authenticated
  using      ((auth.jwt() ->> 'email') = 'CORREO_DEL_DUEÑO')
  with check ((auth.jwt() ->> 'email') = 'CORREO_DEL_DUEÑO');

-- 3. Solo si al añadir un sabor sale "permission denied for sequence":
-- grant usage, select on sequence public.sabores_id_seq to authenticated;
