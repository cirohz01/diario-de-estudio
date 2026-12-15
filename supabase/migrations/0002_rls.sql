-- 0002 — Aislamiento por usuario.
-- RLS activo en las tres tablas. Sin política no hay acceso, aunque el rol
-- tenga privilegios: las dos capas deben permitir la operación.

alter table public.usuarios enable row level security;
alter table public.sesiones_estudio enable row level security;
alter table public.objetivos enable row level security;

-- `usuarios`: solo lectura de la fila propia. La crea el trigger desde auth.users.
revoke all on public.usuarios from anon, authenticated;
grant select on public.usuarios to authenticated;

create policy usuarios_select_propio
  on public.usuarios
  for select
  to authenticated
  using (id = auth.uid());

-- `sesiones_estudio`: leer y crear las propias. La v1 no edita ni borra.
revoke all on public.sesiones_estudio from anon;
revoke update, delete on public.sesiones_estudio from authenticated;
grant select, insert on public.sesiones_estudio to authenticated;

create policy sesiones_select_propias
  on public.sesiones_estudio
  for select
  to authenticated
  using (usuario_id = auth.uid());

create policy sesiones_insert_propias
  on public.sesiones_estudio
  for insert
  to authenticated
  with check (usuario_id = auth.uid());

-- `objetivos`: leer, crear, cambiar y quitar el propio.
revoke all on public.objetivos from anon;
grant select, insert, update, delete on public.objetivos to authenticated;

create policy objetivos_select_propios
  on public.objetivos
  for select
  to authenticated
  using (usuario_id = auth.uid());

create policy objetivos_insert_propios
  on public.objetivos
  for insert
  to authenticated
  with check (usuario_id = auth.uid());

create policy objetivos_update_propios
  on public.objetivos
  for update
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

create policy objetivos_delete_propios
  on public.objetivos
  for delete
  to authenticated
  using (usuario_id = auth.uid());
