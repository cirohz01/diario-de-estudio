-- 0004 — Caducidad de sesiones y solicitudes de recuperación.

create table public.recuperaciones (
  email text primary key,
  solicitado_en timestamptz not null default now()
);

comment on table public.recuperaciones is
  'Última solicitud de recuperación por email. Sirve para que el enlace caduque en 1 h aunque GoTrue use un plazo mayor.';

alter table public.recuperaciones enable row level security;
revoke all on public.recuperaciones from anon, authenticated;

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

  delete from public.limites
   where ventana_inicio < now() - interval '1 day';

  return v_borradas;
end;
$$;

revoke all on function public.limpiar_sesiones_inactivas()
  from public, anon, authenticated;
grant execute on function public.limpiar_sesiones_inactivas()
  to service_role;

-- pg_cron está disponible en Supabase local y alojado. Si el plan cambiara y
-- dejara de estarlo, el endpoint protegido del servidor haría esta limpieza.
create extension if not exists pg_cron;

select cron.schedule(
  'limpiar-sesiones',
  '17 3 * * *',
  $$select public.limpiar_sesiones_inactivas()$$
);
