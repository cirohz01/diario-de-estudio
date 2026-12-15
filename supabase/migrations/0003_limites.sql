-- 0003 — Límites de peticiones.
-- Tabla interna y función atómica. Solo la llama el servidor con la clave de
-- servicio: si estuviera abierta a `anon`, cualquiera podría bloquear la cuenta
-- de otra persona consumiendo su límite.

create table public.limites (
  clave text primary key,
  ventana_inicio timestamptz not null default now(),
  contador integer not null default 0,
  constraint limites_contador_positivo check (contador >= 0)
);

create index limites_por_ventana on public.limites (ventana_inicio);

alter table public.limites enable row level security;
revoke all on public.limites from anon, authenticated;

-- Devuelve `true` si la petición entra dentro del límite y `false` si lo supera.
-- La ventana se reinicia sola cuando caduca.
create or replace function public.consumir_limite(
  p_clave text,
  p_maximo integer,
  p_ventana_segundos integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ahora timestamptz := now();
  v_contador integer;
begin
  if p_clave is null or btrim(p_clave) = '' then
    raise exception 'La clave del límite es obligatoria' using errcode = '22023';
  end if;

  if p_maximo < 1 or p_ventana_segundos < 1 then
    raise exception 'Límite inválido' using errcode = '22023';
  end if;

  insert into public.limites as l (clave, ventana_inicio, contador)
  values (p_clave, v_ahora, 1)
  on conflict (clave) do update
    set contador = case
          when l.ventana_inicio <= v_ahora - make_interval(secs => p_ventana_segundos)
            then 1
          else l.contador + 1
        end,
        ventana_inicio = case
          when l.ventana_inicio <= v_ahora - make_interval(secs => p_ventana_segundos)
            then v_ahora
          else l.ventana_inicio
        end
  returning l.contador into v_contador;

  -- Limpieza barata: las ventanas de más de un día ya no sirven.
  delete from public.limites
  where ventana_inicio < v_ahora - interval '1 day';

  return v_contador <= p_maximo;
end;
$$;

revoke all on function public.consumir_limite(text, integer, integer)
  from public, anon, authenticated;

grant execute on function public.consumir_limite(text, integer, integer)
  to service_role;
