-- 0001 — Esquema base del Diario de Estudio.
-- Las columnas con mayúsculas van entre comillas dobles: Postgres las pliega
-- a minúsculas si no se citan y el resto del código espera `creadoEn`.

create table public.usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  email_verificado boolean not null default false,
  "creadoEn" timestamptz not null default now()
);

comment on table public.usuarios is
  'Copia mínima de auth.users para claves foráneas y RLS. La rellena un trigger.';

create table public.sesiones_estudio (
  id uuid primary key,
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  fecha date not null,
  tema text not null,
  minutos numeric not null,
  "creadoEn" timestamptz not null default now(),
  "actualizadoEn" timestamptz not null default now(),
  origen_id text,
  constraint sesiones_tema_no_vacio check (btrim(tema) <> ''),
  constraint sesiones_minutos_validos check (
    minutos > 0
    and minutos not in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
  ),
  constraint sesiones_origen_unico unique (usuario_id, origen_id)
);

comment on table public.sesiones_estudio is
  'Una sesión de estudio. `fecha` es local; puede ser futura y entonces no suma.';

create index sesiones_por_usuario_fecha
  on public.sesiones_estudio (usuario_id, "creadoEn" desc);

create index sesiones_por_usuario_dia
  on public.sesiones_estudio (usuario_id, fecha);

create table public.objetivos (
  usuario_id uuid primary key references public.usuarios (id) on delete cascade,
  minutos integer not null,
  "actualizadoEn" timestamptz not null default now(),
  constraint objetivos_rango check (minutos between 1 and 10080)
);

comment on table public.objetivos is
  'Objetivo semanal: una fila por usuario. Quitarlo es borrar la fila.';

-- ---------------------------------------------------------------------------
-- Triggers de sesiones: el servidor manda sobre usuario, creadoEn y actualizadoEn.
-- ---------------------------------------------------------------------------

create or replace function public.preparar_sesion()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new."creadoEn" := now();
  else
    new."creadoEn" := old."creadoEn";
    if new.usuario_id <> old.usuario_id then
      raise exception 'No se puede cambiar el usuario de una sesión'
        using errcode = '42501';
    end if;
  end if;

  new."actualizadoEn" := now();

  if v_uid is not null then
    if new.usuario_id is null then
      new.usuario_id := v_uid;
    elsif new.usuario_id <> v_uid then
      raise exception 'No puedes escribir datos de otro usuario'
        using errcode = '42501';
    end if;
  elsif new.usuario_id is null then
    raise exception 'usuario_id es obligatorio' using errcode = '23502';
  end if;

  return new;
end;
$$;

create trigger preparar_sesion
before insert or update on public.sesiones_estudio
for each row execute function public.preparar_sesion();

-- ---------------------------------------------------------------------------
-- Triggers del objetivo.
-- ---------------------------------------------------------------------------

create or replace function public.preparar_objetivo()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  new."actualizadoEn" := now();

  if v_uid is not null then
    if new.usuario_id is null then
      new.usuario_id := v_uid;
    elsif new.usuario_id <> v_uid then
      raise exception 'No puedes escribir datos de otro usuario'
        using errcode = '42501';
    end if;
  elsif new.usuario_id is null then
    raise exception 'usuario_id es obligatorio' using errcode = '23502';
  end if;

  return new;
end;
$$;

create trigger preparar_objetivo
before insert or update on public.objetivos
for each row execute function public.preparar_objetivo();

-- ---------------------------------------------------------------------------
-- Sincronización desde auth.users.
-- GoTrue escribe como `supabase_auth_admin`; por eso el trigger es SECURITY DEFINER.
-- ---------------------------------------------------------------------------

create or replace function public.sincronizar_usuario()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.email is null then
    return new;
  end if;

  insert into public.usuarios (id, email, email_verificado, "creadoEn")
  values (
    new.id,
    new.email,
    new.email_confirmed_at is not null,
    coalesce(new.created_at, now())
  )
  on conflict (id) do update
    set email = excluded.email,
        email_verificado = excluded.email_verificado;

  return new;
end;
$$;

create trigger sincronizar_usuario
after insert or update of email, email_confirmed_at on auth.users
for each row execute function public.sincronizar_usuario();
