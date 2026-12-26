# Runbook — Restauración de copias

Cómo recuperar el Diario de Estudio desde una copia cifrada y cómo se prueba
cada trimestre. Cubre el RTO ≤ 24 h de RNF-6.

> **Nunca restaures una copia de producción sobre la base de producción.** Se
> restaura en un proyecto **staging** nuevo, se comprueba y solo después se
> decide el paso a producción.

---

## Restauración en un proyecto Supabase alojado (staging)

> Este procedimiento es para un proyecto **alojado** (staging). El ensayo del
> 2026-12-22 se hizo en local con Docker, no en un proyecto alojado (ver más
> abajo); el primer ensayo con copia de **producción** en un proyecto alojado
> está programado para el **2027-03-22**.

Requisitos:

- Proyecto Supabase **staging** en la UE (Fráncfort), separado de producción.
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
# Bucket con jurisdicción EU: el endpoint lleva .eu.
aws s3 cp "s3://<bucket>/prod/AAAA-MM-DD.sql.age" "./copia.sql.age" \
  --endpoint-url "https://<cuenta-r2>.eu.r2.cloudflarestorage.com"

age -d -i "C:\ruta\clave-privada-age.txt" -o "copia.sql" "copia.sql.age"
```

> Las copias de **producción** viven bajo el prefijo `prod/`. La copia de
> staging `2026-12-22.sql.age` está en la **raíz** del bucket y es histórica
> (se borrará con el ciclo de vida de 90 días; no intentes borrarla antes por
> Bucket Lock). Para descargar una copia de staging antigua, quita `prod/`.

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
| Copia usada | `prod/AAAA-MM-DD.sql.age` |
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

### Registro de ensayos

| Fecha | Copia usada | Entorno | Resultado | Notas |
|---|---|---|---|---|
| 2026-12-22 | `2026-12-22.sql.age` | Base temporal **local en Docker** (copia de staging `ejnvrfwhtewkfijveiap`, no proyecto alojado) | OK con salvedad local de `auth` | 2 usuarios, 13 sesiones, 1 objetivo, 2 `auth.users`, 7 políticas RLS; ver detalle abajo |

- **Próximo ensayo: 2027-03-22**, con una copia de **producción**
  (`prod/AAAA-MM-DD.sql.age`) y, si se confirma, en un proyecto Supabase
  alojado (propuesto para esa fecha; el de 2026-12-22 fue local en Docker).

---

## Ensayo local con la copia cifrada de staging (2026-12-22)

| Campo | Valor |
|---|---|
| Fecha | 2026-12-22 |
| Copia usada | `2026-12-22.sql.age` (descargada de R2, 31 000 bytes) |
| Proyecto de origen | staging `ejnvrfwhtewkfijveiap` (migraciones `0001`–`0005`, seed ficticio: Ana/Bruno) |
| Base restaurada | Temporal en Docker `diario-restauracion-t10`, puerto local 54400 → 5432, base `postgres`, imagen `public.ecr.aws/supabase/postgres:17.12.0.009` |
| Descifrado | Sí: `age` 1.4.0 → `restauracion.sql` de 29 341 bytes, 5 `CREATE TABLE` y 31 `COPY` |
| Esquema y datos | OK: 0 errores y 0 avisos tras preparar el esquema `auth` (ver notas) |
| Recuentos | `auth.users`: 2 · `public.usuarios`: 2 · `public.sesiones_estudio`: 13 (Ana 12, Bruno 1) · `public.objetivos`: 1 (Ana, 300 min) · `auth.identities`: 2 · `public.limites`: 0 · `public.recuperaciones`: 0 |
| Fechas y clave foránea | 13 sesiones con fecha no nula y minutos > 0, 12 días distintos, rango 2026-11-16 a 2026-12-20; `usuarios_id_fkey` → `auth.users` validada |
| Políticas RLS | 7 en `public` (4 en `objetivos`, 2 en `sesiones_estudio`, 1 en `usuarios`); RLS activa en las 5 tablas de `public` (`limites`, `objetivos`, `recuperaciones`, `sesiones_estudio`, `usuarios`) |
| Funciones | `public.consumir_limite(text, integer, integer)` y `public.limpiar_sesiones_inactivas()` presentes |
| Aislamiento 2 usuarios | OK en transacción revertida: Ana ve 12 sesiones, 1 usuario y 1 objetivo; Bruno ve 1 sesión, 1 usuario y 0 objetivos |
| Trigger de auth recreado | Sí: `sincronizar_usuario` sobre `auth.users` con el SQL del paso 3 |
| Limpieza | Contenedor `diario-restauracion-t10` eliminado; `restauracion.sql` y `2026-12-22.sql.age` borrados de Temp (carpeta eliminada); sin restos en el repositorio |
| Incidencias / notas | Ver «Incidencias de la imagen local» abajo |
| Quién | Agente implementador SDD (asistido) |

**Incidencias de la imagen local:**

- La imagen `public.ecr.aws/supabase/postgres` trae un esquema `auth` antiguo
  (5 tablas, columna `confirmed_at` en vez de `email_confirmed_at`, sin
  `auth.identities` y `auth.uid()` leyendo `request.jwt.claim.sub`), no el que
  deja GoTrue en un proyecto Supabase alojado. Al restaurar sin más sobre la
  imagen local, fallan 25 `COPY` de `auth.*` (`column "email_confirmed_at" of
  relation "users" does not exist`, `column "parent" of relation
  "refresh_tokens" does not exist`, `column "ip_address" of relation
  "audit_log_entries" does not exist` y 22 `relation "auth.…" does not exist`);
  `public` sí se restaura, pero `auth.users` queda a 0 y los datos de `public`
  apuntan a usuarios de `auth` inexistentes. No es un problema de la copia: es
  andamiaje del contenedor local.
- Solución local: inicializar `auth` con las migraciones de GoTrue v2.199.0
  (imagen local `public.ecr.aws/supabase/gotrue:v2.199.0`, `auth migrate`,
  78 migraciones) y restaurar como `supabase_admin` (el usuario `postgres` de
  la imagen no tiene permisos sobre los objetos de `auth` creados por GoTrue;
  en un proyecto Supabase alojado el esquema `auth` ya existe con sus
  permisos). Después, la restauración termina con 0 errores y 0 avisos.
- El `migrate` de GoTrue creó `public.schema_migrations` (78 filas) como
  andamiaje local; se borró para dejar en `public` solo las 5 tablas del
  volcado. La extensión `pg_cron` del volcado se instaló sin error en la base
  `postgres` de la imagen `17.12.0.009`.
- No se tocó el Supabase local, ni staging/producción remotos, ni R2. El
  volcado descifrado y el `.age` se borraron de Temp al terminar.

**Limitación:** la copia es de staging con el seed ficticio (Ana/Bruno) y el
ensayo fue **local en Docker**, no en un proyecto Supabase alojado. El ensayo
con una copia de **producción** (y en un proyecto alojado, si se confirma) está
programado para el **2027-03-22** (la restauración real se haría en un proyecto
staging vacío).

### Comandos usados (bash en Windows; en PowerShell adapta `$TEMP`)

```bash
# 0. age 1.4.0 instalado con winget (no está en el PATH del equipo): usa su ruta
#    <ruta-age> sin añadirlo a dependencias del repo.

# 1. Descifrar en $TEMP/restauracion (nunca imprimir el contenido)
<ruta-age> -d -i "<ruta-clave>" -o "$TEMP/restauracion/restauracion.sql" \
  "$TEMP/restauracion/2026-12-22.sql.age"
ls -l "$TEMP/restauracion/restauracion.sql"            # ~29 KB
grep -c 'CREATE TABLE' "$TEMP/restauracion/restauracion.sql"   # 5
grep -c 'COPY' "$TEMP/restauracion/restauracion.sql"           # 31

# 2. Postgres temporal (imagen fijada; puerto 54400)
docker run -d --name diario-restauracion-t10 \
  -e POSTGRES_PASSWORD=ensayo -p 54400:5432 \
  public.ecr.aws/supabase/postgres:17.12.0.009
for i in $(seq 1 30); do sleep 2; \
  docker exec diario-restauracion-t10 pg_isready -U postgres -h 127.0.0.1 -p 5432 && break; \
done

# 3. Preparar el esquema auth como en un proyecto Supabase alojado
docker exec -e PGPASSWORD=ensayo diario-restauracion-t10 \
  psql -h 127.0.0.1 -U supabase_admin -d postgres -X \
  -c 'drop schema if exists auth cascade; create schema auth;'
docker run --rm \
  -e GOTRUE_DB_DRIVER=postgres \
  -e "DATABASE_URL=postgres://supabase_admin:ensayo@host.docker.internal:54400/postgres?sslmode=disable" \
  -e API_EXTERNAL_URL=http://localhost:9999 \
  -e GOTRUE_SITE_URL=http://localhost:9999 \
  -e GOTRUE_JWT_SECRET=secreto-local-de-ensayo \
  --entrypoint /usr/local/bin/auth \
  public.ecr.aws/supabase/gotrue:v2.199.0 migrate

# 4. Copiar y restaurar (0 errores; en Git Bash, MSYS_NO_PATHCONV=1 evita que
#    /tmp/... se convierta en ruta de Windows)
docker cp "$TEMP/restauracion/restauracion.sql" \
  diario-restauracion-t10:/tmp/restauracion.sql
MSYS_NO_PATHCONV=1 docker exec diario-restauracion-t10 sh -c \
  'psql "postgresql://supabase_admin:ensayo@127.0.0.1:5432/postgres" -X -q \
   -v ON_ERROR_STOP=0 -f /tmp/restauracion.sql > /tmp/restore.log 2>&1'
# Revisar SOLO las líneas ERROR/AVISO del log; nunca imprimir el volcado.

# 5. Recrear el trigger de sincronización (paso 3 de este runbook) y verificar
#    recuentos, RLS (pg_policies/pg_tables), funciones, fechas y FK con psql:
docker exec -i -e PGPASSWORD=ensayo diario-restauracion-t10 \
  psql -h 127.0.0.1 -U supabase_admin -d postgres -X -tA

# 6. Limpiar
docker rm -f diario-restauracion-t10
rm -f "$TEMP/restauracion/restauracion.sql" \
  "$TEMP/restauracion/2026-12-22.sql.age"
rmdir "$TEMP/restauracion"
```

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
- Despliegue: [`despliegue.md`](despliegue.md)
