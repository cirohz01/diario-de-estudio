-- 0005 — Privilegios de `service_role` en `public`.
-- En Supabase alojado, `postgres` no concede por defecto privilegios de tabla
-- a `service_role` sobre lo que crean las migraciones. Sin esto, el servidor
-- (que usa la clave de servicio para `/api/salud`, límites y mantenimiento)
-- recibe `42501` al leer `public.*` y `/api/salud` devuelve 503.
-- No se toca `anon` ni `authenticated`: ellos ya tienen lo suyo y pasan por RLS.

-- Uso del esquema para poder nombrar las tablas.
grant usage on schema public to service_role;

-- Tablas actuales de `public`.
grant select, insert, update, delete on all tables in schema public
  to service_role;

-- Secuencias actuales (por si en el futuro hay columnas con `serial`/`identity`).
grant usage, select on all sequences in schema public
  to service_role;

-- Y lo mismo para lo que se cree más adelante ejecutando migraciones como
-- `postgres` (el propietario actual). Así una migración futura no vuelve a
-- dejar a `service_role` sin acceso.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;

alter default privileges in schema public
  grant usage, select on sequences to service_role;
