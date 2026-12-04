-- ============================================================
--  Tabla "ajustes": precio de la mensajería por km
--  Pegar en Supabase → SQL Editor → Run
--  Cambia CORREO_DEL_DUEÑO por el correo del dueño (las dos veces).
-- ============================================================

-- Una sola fila (id = 1) con los ajustes del negocio.
create table public.ajustes (
  id int primary key default 1 check (id = 1),
  precio_km numeric not null default 220 check (precio_km >= 0)
);
insert into public.ajustes (id, precio_km) values (1, 220);

-- Todos pueden leer; solo el dueño puede cambiar.
grant select on public.ajustes to anon, authenticated;
grant update on public.ajustes to authenticated;
alter table public.ajustes enable row level security;

create policy "lectura pública" on public.ajustes
  for select using (true);

create policy "solo el dueño modifica" on public.ajustes
  for update to authenticated
  using      ((auth.jwt() ->> 'email') = 'CORREO_DEL_DUEÑO')
  with check ((auth.jwt() ->> 'email') = 'CORREO_DEL_DUEÑO');
