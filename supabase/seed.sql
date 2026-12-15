-- Datos ficticios para local y staging. Nunca se cargan en producción.
-- Las contraseñas son de prueba: no protegen nada real.

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at,
  raw_app_meta_data,
  raw_user_meta_data,
  confirmation_token,
  recovery_token,
  email_change_token_new,
  email_change_token_current,
  email_change,
  phone_change,
  phone_change_token,
  reauthentication_token
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-4111-8111-111111111111',
    'authenticated',
    'authenticated',
    'ana@ejemplo.test',
    extensions.crypt('clave-de-ana-1', extensions.gen_salt('bf')),
    now() - interval '70 days',
    now() - interval '70 days',
    now() - interval '70 days',
    '{"provider":"email","providers":["email"]}',
    '{"nombre":"Ana"}',
    '', '', '', '', '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-4222-8222-222222222222',
    'authenticated',
    'authenticated',
    'bruno@ejemplo.test',
    extensions.crypt('clave-de-bruno-1', extensions.gen_salt('bf')),
    now() - interval '40 days',
    now() - interval '40 days',
    now() - interval '40 days',
    '{"provider":"email","providers":["email"]}',
    '{"nombre":"Bruno"}',
    '', '', '', '', '', '', '', ''
  )
on conflict (id) do nothing;

-- Identidades de email, necesarias para el login con contraseña.
insert into auth.identities (
  user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
)
select
  u.id,
  u.id::text,
  'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email),
  now(),
  u.created_at,
  now()
from auth.users u
where u.email in ('ana@ejemplo.test', 'bruno@ejemplo.test')
  and not exists (
    select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email'
  );

-- Sesiones de Ana: racha de 3 días, huecos y una fecha futura que no suma.
insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos, origen_id)
values
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date, 'Repaso de SQL', 45, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 1, 'Ejercicios de JavaScript', 30, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 2, 'Lectura de documentación', 20, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 5, 'Práctica de CSS', 60, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 6, 'Práctica de CSS', 15, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 10, 'Repaso de SQL', 25, 'ana-vieja-1'),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 11, 'Repaso de SQL', 35, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 12, 'Repaso de SQL', 50, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 13, 'Repaso de SQL', 10, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 30, 'Proyecto personal', 90, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date - 31, 'Proyecto personal', 80, null),
  (gen_random_uuid(), '11111111-1111-4111-8111-111111111111', current_date + 3, 'Planificación', 40, null);

insert into public.objetivos (usuario_id, minutos)
values ('11111111-1111-4111-8111-111111111111', 300)
on conflict (usuario_id) do nothing;

-- Bruno: un solo día, sin objetivo, para probar el aislamiento.
insert into public.sesiones_estudio (id, usuario_id, fecha, tema, minutos, origen_id)
values
  (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', current_date - 1, 'Fundamentos de redes', 55, null);
