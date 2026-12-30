-- 0006 — Permiso de un solo uso para cambiar la contraseña.
-- Lo crea el servidor tras un enlace de recuperación válido y va ligado a la
-- sesión que abrió ese enlace. El cliente no puede leerlo ni fabricarlo.

create table public.permisos_recuperacion (
  session_id uuid primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  caduca_en timestamptz not null
);

comment on table public.permisos_recuperacion is
  'Sesiones que pueden cambiar la contraseña sin conocer la anterior, durante 15 minutos.';

alter table public.permisos_recuperacion enable row level security;
revoke all on public.permisos_recuperacion from anon, authenticated;
grant select, insert, update, delete on public.permisos_recuperacion
  to service_role;

-- La limpieza diaria borra también los permisos caducados.
create or replace function public.limpiar_sesiones_inactivas()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_borradas integer;
begin
  delete from auth.sessions
   where coalesce(refreshed_at, updated_at) < (now() at time zone 'utc') - interval '30 days'
      or (not_after is not null and not_after < now());
  get diagnostics v_borradas = row_count;

  delete from public.recuperaciones
   where solicitado_en < now() - interval '1 day';

  delete from public.permisos_recuperacion
   where caduca_en < now();

  delete from public.limites
   where ventana_inicio < now() - interval '1 day';

  return v_borradas;
end;
$$;
