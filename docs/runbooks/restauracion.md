# Runbook — Restauración de copias

Cómo recuperar el Diario de Estudio desde una copia cifrada y cómo se prueba
cada trimestre. Cubre el RTO ≤ 24 h de RNF-6.

> **Nunca restaures una copia de producción sobre la base de producción.** Se
> restaura en un proyecto **staging** nuevo, se comprueba y solo después se
> decide el paso a producción.

---

## Restauración en staging (se hará en T10)

Requisitos:

- Proyecto Supabase **staging** en la UE, separado de producción.
- Copia `.age` descargada de R2.
- Clave **privada** de `age` en tu equipo (nunca en el repositorio).
- `psql` (cliente de PostgreSQL) y **age ≥ 1.4** instalados en tu equipo. La
  clave del proyecto se generó con age 1.4 y es post-cuántica (`age1pq…`): el
  paquete `age` de `apt` puede ser antiguo y fallar con `pq plugin: couldn't
  start plugin: exec: "age-plugin-pq": executable file not found in $PATH`.
  Usa el release oficial de GitHub (`v1.4.0`, el mismo que instala el
  workflow de copias con `sha256` verificado) o superior, y ábrelo con la
  clave privada correspondiente.

### 1. Descargar y descifrar

```bash
aws s3 cp "s3://<bucket>/AAAA-MM-DD.sql.age" "./copia.sql.age" \
  --endpoint-url "https://<cuenta-r2>.r2.cloudflarestorage.com"

age -d -i "C:\ruta\clave-privada-age.txt" -o "copia.sql" "copia.sql.age"
```

### 2. Restaurar en staging

Con la cadena de conexión de **staging** en `STAGING_DB_URL`:

```bash
psql "$STAGING_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f copia.sql
```

- El volcado incluye el esquema de `public` y los datos de `public` y `auth`.
- Supabase ya trae los esquemas `auth`, `extensions`, `vault` y las
  extensiones; no hace falta crearlos.
- El proyecto staging debe estar **vacío** (sin usuarios ni sesiones). Si no,
  la restauración puede chocar con claves duplicadas.

### 3. Recrear el trigger de sincronización

El volcado no incluye el trigger sobre `auth.users` porque ese esquema es de
GoTrue. Después de restaurar, ejecuta una vez:

```sql
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'sincronizar_usuario') then
    create trigger sincronizar_usuario
      after insert or update of email, email_confirmed_at on auth.users
      for each row execute function public.sincronizar_usuario();
  end if;
end $$;
```

> El volcado tampoco incluye `supabase_migrations`. No lances
> `supabase db push` a ciegas sobre una base restaurada: primero decide si el
> volcado es la fuente de verdad o si vas a reaplicar migraciones desde cero.

### 4. Verificar filas

```sql
select 'usuarios', count(*) from public.usuarios
union all select 'sesiones', count(*) from public.sesiones_estudio
union all select 'objetivos', count(*) from public.objetivos
union all select 'auth_users', count(*) from auth.users;
```

Compara con los recuentos de producción del día de la copia. Si no coinciden,
no sigas: documenta la diferencia.

### 5. Verificar RLS

```sql
-- Deben aparecer 7 políticas: 4 de objetivos, 2 de sesiones y 1 de usuarios.
select tablename, policyname
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- RLS debe estar activo en las cinco tablas.
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Prueba de aislamiento con dos usuarios (sustituye los UUID por los reales):

```sql
set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"<uuid-usuario-1>","role":"authenticated"}', true);
select count(*) from public.sesiones_estudio;  -- solo las suyas
select count(*) from public.usuarios;           -- solo su fila

reset role;
set role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"<uuid-usuario-2>","role":"authenticated"}', true);
select count(*) from public.sesiones_estudio;  -- otro número, nunca las del primero
```

### 6. Terminar

- Borra `copia.sql` y `copia.sql.age` del equipo cuando acabes.
- Si la restauración era un ensayo, borra el proyecto staging o vuelve a
  dejarlo vacío.
- Anota el resultado en el registro trimestral.

---

## Ensayo trimestral

Se hace **cada trimestre** en staging, con fecha y resultado. Plantilla:

| Campo | Valor |
|---|---|
| Fecha | AAAA-MM-DD |
| Copia usada | `AAAA-MM-DD.sql.age` |
| Proyecto staging | `<proyecto-staging>` |
| Descifrado | Sí / No |
| Esquema y datos | OK / Incidencias |
| Recuentos | usuarios: — · sesiones: — · objetivos: — |
| Políticas RLS | 7 / Incidencias |
| Aislamiento 2 usuarios | OK / Incidencias |
| Trigger de auth recreado | Sí / No |
| Limpieza | Base y archivos borrados: Sí / No |
| Incidencias / notas | — |
| Quién | — |

Si algo falla, se abre una incidencia y **no se da el trimestre por bueno**
hasta restaurar una copia con éxito.

---

## Ensayo local hecho en T8 (2026-12-12)

Objetivo: comprobar que el volcado se restaura en una base **nueva** sin tocar
los datos del proyecto.

Herramientas disponibles en este equipo:

- **No** hay `age` instalado.
- **No** hay `psql` ni `pg_dump` en el PATH.
- Sí hay Docker con el Postgres de Supabase local y la CLI de Supabase.

Pasos realizados:

1. Copia sin cifrar a una carpeta temporal:
   `node scripts/copia.js --sin-cifrar --salida <temp>/ensayo`.
   Resultado: `2026-12-12.sql`, 102 KB (esquema + datos).
2. Base temporal nueva `restauracion_t8` en el Postgres local. **No** se tocó
   la base `postgres`.
3. Como una base vacía no trae el andamiaje de Supabase, se crearon los
   esquemas `auth`, `extensions`, `vault`, etc. y las extensiones, y se
   restauró un volcado de esquema de `auth` desde la base original.
4. Se restauró el volcado completo (quitando solo la línea de `pg_cron`, que
   solo puede instalarse en la base `postgres`).
5. Verificación:

| Dato | Original | Restaurado |
|---|---|---|
| `public.usuarios` | 2 | 2 |
| `public.sesiones_estudio` | 13 | 13 |
| `public.objetivos` | 1 | 1 |
| `auth.users` | 2 | 2 |
| Políticas RLS en `public` | 7 | 7 |

Prueba de aislamiento: el primer usuario vio **12** sesiones y el segundo
**1**; cada uno vio solo su fila en `public.usuarios`. RLS activo en las cinco
tablas.

6. Limpieza: se borró la base `restauracion_t8` y todos los archivos
   temporales. No quedó ningún `.sql` ni `.age` en el repositorio.

Limitaciones de este ensayo:

- **Sin `age` local**, así que el descifrado real no se probó aquí; el
  workflow de CI instala **age 1.4.0** oficial (tarball fijado con `sha256`),
  que soporta las claves post-cuánticas `age1pq…` de age 1.4. Para el ensayo
  de restauración con copia cifrada hace falta age ≥ 1.4 en el equipo.
- La base temporal no tiene GoTrue: se creó el esquema `auth` a mano y no se
  recreó el trigger `sincronizar_usuario`. En un proyecto Supabase alojado,
  `auth` ya existe y el paso 3 de la restauración es obligatorio.
- `pg_cron` no se pudo instalar en la base temporal; en producción ya está
  instalado.
- El ensayo usó los datos ficticios del seed local, no datos reales.

---

## Enlaces

- Copias y export mensual: [`copias.md`](copias.md)
- Proyecto pausado: [`pausa.md`](pausa.md)
- Despliegue previsto (T10): [`despliegue.md`](despliegue.md)
